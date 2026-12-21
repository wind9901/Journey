import { KeyRound, ArrowDown, ArrowUp, CalendarDays, Car, Check, Minus, SlidersHorizontal, TrainFront, ChevronDown, Plus, EyeOff, Eye, ExternalLink, MapPin, Star, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import type { Option, Trip } from '@/lib/types'
import { KIND_SHORT } from '@/lib/types'
import { dayDate, fmtShort, gDir, gPhotos, gSearch, gSearchName, isLineTransport, money, placeOf, rentalShop, selKey, type Row } from '@/lib/derive'
import { hasGoogleKey, usePhotos } from '@/lib/gmaps'
import { durText, fromMin, STAY, toMin, useDepartures, type Departure, type RowEst } from '@/lib/routes'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { StatusPill } from '@/components/ui/status'
import { KindIcon } from './KindIcon'
import { Confirm } from './Confirm'
import { cn, uid } from '@/lib/utils'

interface Props {
  row: Row; trip: Trip; prev?: Row; next?: Row; nDays: number; open: boolean
  onToggle: () => void; update: (fn: (t: Trip) => void) => void
  est?: RowEst
  after?: Row[] // 同一天後面的項目（調整時間時一起移動）
  cascade?: boolean
  onPullEarlier?: (minutes: number) => void
  rental?: 'pickup' | 'dropoff'
}

const entryOf = (t: Trip, id: string) => t.plan.find(e => e.id === id)!

export function ItemCard({ row, trip, prev, next, nDays, open, onToggle, update, est, after = [], cascade = true, onPullEarlier, rental }: Props) {
  const { entry, item, opt } = row
  const cur = trip.content.currency
  const [del, setDel] = useState(false)
  const [adding, setAdding] = useState(false)
  const [showAlts, setShowAlts] = useState(false)
  const [adjOpen, setAdjOpen] = useState(false)
  const canConfirm = row.kind === 'hotel' || row.kind === 'transport'
  const confirmed = canConfirm && !!entry.confirmed
  const timeRef = useRef<HTMLInputElement>(null)
  const setTime = (v: string) => {
    const delta = toMin(v) - toMin(row.time)
    if (!delta) return
    const stop = after.findIndex(r => r.entry.fixed || r.entry.confirmed || (r.kind === 'transport' && r.mode === 'transit' && !r.skipped))
    const movable = stop < 0 ? after : after.slice(0, stop)
    update(t => {
      const me = entryOf(t, entry.id); me.time = v
      if (me.fixed && me.fixed.dep !== v) delete me.fixed
      if (cascade) movable.forEach(r => { const e = t.plan.find(x => x.id === r.entry.id); if (e) e.time = fromMin(Math.min(23 * 60 + 59, Math.max(0, toMin(r.time) + delta))) })
    })
    if (cascade && movable.length) toast(`後面 ${movable.length} 個項目一起${delta > 0 ? '延後' : '提前'} ${Math.abs(delta)} 分`)
  }
  const shifted = !!est?.estStart && !row.skipped
  const status = row.skipped ? { label: '略過', tone: 'off' as const } : opt?.status
  const optIdx = item && opt ? row.options.indexOf(opt) : 0
  const swap = (o?: Row) => o && update(t => { const a = entryOf(t, entry.id), b = entryOf(t, o.entry.id); a.time = o.time; b.time = row.time })
  const bodyId = `body-${entry.id}`
  const stayNow = entry.stay ?? (est?.estEnd ? ((toMin(est.estEnd) - toMin(est.estStart ?? row.time)) + 1440) % 1440 : STAY[row.kind])
  const from = placeOf(trip.content, item?.from), to = placeOf(trip.content, item?.to)
  const mapHref = row.kind === 'transport' && from && to ? gDir([from, to], row.mode)
    : row.place ? gSearch(row.place) : gSearchName(opt?.sub || row.name)

  const line = isLineTransport(row)
  const rentalChip = (role: 'pickup' | 'dropoff') => {
    const shop = rentalShop(trip, row, role)
    const p = role === 'pickup' ? from ?? row.place : row.place ?? to
    return (
      <div className="rental-chip flex min-h-[40px] items-center gap-2 rounded-lg px-3 py-1.5 text-sm">
        <KeyRound className="size-4 shrink-0 text-accent" aria-hidden />
        <span className="shrink-0 font-medium text-accent">{role === 'pickup' ? '取車' : '還車'}</span>
        <span className="min-w-0 flex-1 leading-snug">{shop || (role === 'pickup' ? '租車' : '還車')}</span>
        {(p || shop) && <a href={shop ? gSearchName(shop) : gSearch(p!)} target="_blank" rel="noopener noreferrer" aria-label={`在 Google 地圖開啟：${shop || p?.label}（開新分頁）`}
          className="-my-1 -mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-md text-primary hover:bg-soft"><MapPin className="size-4" aria-hidden /></a>}
      </div>
    )
  }
  if (line && !open) {
    const arrive = est?.estArrive ?? opt?.arrive
    const dur = est?.car ? `${durText(est.car.durMin)}${est.car.distKm ? `・${est.car.distKm} km` : ''}` : opt?.duration
    const dropOnly = rental === 'dropoff'
    return (
      <article id={`item-${entry.id}`} data-kind="transport" data-line="" className={cn('tl-item tl-line grid grid-cols-[44px_18px_minmax(0,1fr)] gap-x-2 py-2 sm:grid-cols-[60px_24px_minmax(0,1fr)] sm:gap-x-3', row.skipped && 'tl-skip opacity-60')}>
        <div className="pt-2 leading-tight">
          <span className={cn('num font-serif text-sm sm:text-base', shifted ? 'text-warn' : 'text-mute')}>{shifted ? est!.estStart : row.time}</span>
          {!dropOnly && arrive && !row.skipped && <span className={cn('num block text-[11px]', est?.alert ? 'text-bad' : 'text-mute')}>→ {arrive}</span>}
        </div>
        <div className="tl-rail" aria-hidden><span className="tl-icon">{rental ? <KeyRound /> : <KindIcon kind="transport" icon={opt?.icon} />}</span></div>
        <div className="min-w-0 space-y-1.5">
          {rental && rentalChip(rental)}
          {!dropOnly && (
            <button type="button" onClick={onToggle} aria-expanded={false} aria-controls={bodyId}
              className="press flex min-h-[44px] w-full min-w-0 items-center gap-2 rounded-2xl border border-dashed border-line px-3 py-1.5 text-left text-sm hover:bg-soft">
              <KindIcon kind="transport" icon={opt?.icon} className="size-4 shrink-0 text-mute" />
              <span className="min-w-0 flex-1 leading-snug">
                <span className="block">{row.title}</span>
                <span className="block text-xs text-mute">{[opt?.short && opt.short !== row.title ? opt.short : '', dur].filter(Boolean).join('・')}</span>
              </span>
              {confirmed && <Check className="size-3.5 shrink-0 text-accent" aria-label="已確定" />}
              {row.costPP > 0 && <span className="num shrink-0 text-xs text-mute">{money(row.costPP, cur)}/人</span>}
              <ChevronDown className="size-4 shrink-0 text-mute" aria-hidden />
            </button>
          )}
          {dropOnly && <button type="button" onClick={onToggle} className="text-xs text-mute underline-offset-2 hover:underline">備註、費用</button>}
          {est?.alert && !row.skipped && <span role="alert" className="flex"><StatusPill tone="bad" label={est.alert} wrap /></span>}
        </div>
      </article>
    )
  }

  return (
    <article id={`item-${entry.id}`} data-kind={row.kind} className={cn('tl-item fade-in grid grid-cols-[44px_18px_minmax(0,1fr)] gap-x-2 py-3.5 sm:grid-cols-[60px_24px_minmax(0,1fr)] sm:gap-x-3', row.skipped && 'tl-skip opacity-60')}>
      <div className="pt-0.5">
        {shifted && <span className="num block font-serif text-base font-semibold text-warn sm:text-lg" title="依前面行程順延的預估時間">{est!.estStart}</span>}
        {open
          ? <span className="relative inline-block">
              <button type="button" aria-label={`計畫時間 ${row.time}，按一下修改`} onClick={() => { const el = timeRef.current; if (!el) return; try { el.showPicker() } catch { el.focus() } }}
                className={cn('num border-b border-dashed border-mute font-serif leading-tight hover:text-primary', shifted ? 'text-xs text-mute' : 'text-base sm:text-lg')}>{shifted ? `原 ${row.time}` : row.time}</button>
              <input ref={timeRef} type="time" tabIndex={-1} aria-hidden value={row.time} onChange={e => e.target.value && setTime(e.target.value)}
                className="pointer-events-none absolute left-0 top-full h-0 w-0 opacity-0" />
            </span>
          : shifted
            ? <span className="num block text-xs text-mute line-through" aria-label={`原本 ${row.time}`}>{row.time}</span>
            : <span className="num font-serif text-base sm:text-lg">{row.time}</span>}
        {row.kind !== 'transport' && !row.skipped && est?.estEnd && <span className="num mt-0.5 block text-[11px] text-mute">～{est.estEnd}</span>}
        {row.kind === 'transport' && !row.skipped && (est?.estArrive || opt?.arrive) && (
          <span className="mt-1 flex flex-col items-start" aria-label={`預估 ${est?.estArrive ?? opt?.arrive} 抵達`}>
            <span className="move-arrow ml-[13px] sm:ml-[16px]" aria-hidden />
            <span className={cn('num font-serif text-sm sm:text-base', est?.alert ? 'text-bad' : shifted ? 'text-warn' : 'text-mute')}>{est?.estArrive ?? opt?.arrive}</span>
          </span>
        )}
      </div>
      <div className="tl-rail" aria-hidden><span className="tl-dot" /></div>
      <div className="relative">
        {confirmed && <span className="stamp" aria-hidden>確定</span>}
        {line && rental && <div className="mb-2">{rentalChip(rental)}</div>}
        <div className={cn('flex items-start gap-1', row.kind === 'transport' && !line && 'ticket')}>
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={bodyId} className="flex min-w-0 flex-1 items-start justify-between gap-3 text-left">
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-xs text-mute">
              <KindIcon kind={row.kind} icon={opt?.icon} className="size-3.5" />{KIND_SHORT[row.kind]}
              {confirmed ? <span className="ml-1 inline-flex items-center gap-0.5 font-medium text-accent"><Check className="size-3.5" aria-hidden />已確定</span>
                : item && row.options.length > 1 && <span>・{row.options.length} 個方案</span>}
              {!item && <span>・自訂</span>}
            </span>
            <span className="mt-0.5 block font-serif text-[17px] leading-snug sm:text-[19px]">{row.title}</span>
            <span className="mt-0.5 block text-sm text-mute">{row.name !== row.title ? row.name : opt?.sub ?? ''}{opt?.short && opt.short !== row.name ? `・${opt.short}` : ''}</span>
            <span className="num mt-0.5 block text-xs text-mute sm:hidden">{money(row.costPP, cur)} /人{entry.actual != null && <span className="ml-1.5 text-ok">{row.kind === 'hotel' ? '實際' : '自訂'} {money(entry.actual, cur)}{entry.actualPer === 'person' ? '/人' : ''}</span>}</span>
            {status && <StatusPill className="mt-2" tone={status.tone} label={status.label} />}
            {row.kind === 'transport' && !row.skipped && !entry.fixed && (est?.car || est?.transit) && (
              <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-mute">
                <span className="hidden sm:inline">Google 預估</span>
                {est.car && <span className={cn('num inline-flex items-center gap-1', est.mode === 'car' && 'font-medium text-ink')}><Car className="size-3.5" aria-hidden />開車 {durText(est.car.durMin)}{est.car.distKm ? `・${est.car.distKm} km` : ''}</span>}
                {est.transit && <span className={cn('num inline-flex items-center gap-1', est.mode === 'transit' && 'font-medium text-ink')}><TrainFront className="size-3.5" aria-hidden />大眾運輸 {durText(est.transit.durMin)}</span>}
                {est.updatedAt && <span className="num hidden sm:inline">・{new Date(est.updatedAt).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })} 更新</span>}
              </span>
            )}
            {est?.alert && !row.skipped && <span role="alert" className="mt-2 flex"><StatusPill tone="bad" label={est.alert} wrap /></span>}
            {entry.fixed && !row.skipped && <span className="mt-1.5 block text-xs text-mute">已選班次：{entry.fixed.dep} {entry.fixed.fromStop ?? ''} → {entry.fixed.arr} {entry.fixed.toStop ?? ''}・{entry.fixed.label}</span>}
          </span>
          <span className="flex shrink-0 items-center gap-1 pt-1">
            <span className={cn('num hidden text-right text-sm leading-tight sm:block', row.kind === 'transport' && !line && 'ticket-stub')}>{money(row.costPP, cur)}<span className="text-xs text-mute"> /人</span>
              {entry.actual != null && <span className="block text-xs text-ok">{row.kind === 'hotel' ? '實際' : '自訂'} {money(entry.actual, cur)}{entry.actualPer === 'person' ? '/人' : ''}</span>}</span>
            <ChevronDown className={cn('size-4 text-mute transition-transform', open && 'rotate-180')} aria-hidden />
          </span>
        </button>
        <a href={mapHref} target="_blank" rel="noopener noreferrer" aria-label={`在 Google 地圖開啟：${row.name}（開新分頁）`} title="Google 地圖"
          className="-mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-md text-primary hover:bg-soft"><MapPin className="size-5" aria-hidden /></a>
        </div>
        {!!est?.miss && !row.skipped && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {onPullEarlier && <Button size="sm" variant="danger" onClick={() => onPullEarlier(est.miss!)}>前面行程提前 {est.miss} 分</Button>}
            <Button size="sm" variant="outline" onClick={() => { if (!open) onToggle() }}>改選其他班次</Button>
          </div>
        )}

        {open && (
          <div id={bodyId} className="open-body mt-4 space-y-4">
            {canConfirm && (
              <label className={cn('flex w-fit cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm', confirmed ? 'border-ok text-ok' : 'border-line')}>
                <input type="checkbox" className="size-4 accent-[var(--ok)]" checked={confirmed}
                  onChange={e => { const v = e.target.checked; update(t => { const x = entryOf(t, entry.id); if (v) x.confirmed = true; else delete x.confirmed }); if (v) setShowAlts(false) }} />
                已確定{row.kind === 'hotel' ? '（已訂房）' : '（已訂票／已決定）'}
              </label>
            )}
            {row.kind === 'transport' && row.mode === 'transit' && item && (!confirmed || showAlts) && <DeparturePicker row={row} trip={trip} est={est} onPick={d => update(t => {
              const me = entryOf(t, entry.id)
              me.time = d.dep
              me.fixed = { dep: d.dep, arr: d.arr, label: d.lines.join(' → '), fromStop: d.fromStop, toStop: d.toStop }
            })} />}
            {item && (
              <div>
                <Button size="sm" variant="ghost" className="-ml-2 text-mute" aria-expanded={showAlts} onClick={() => setShowAlts(v => !v)}>
                  <ChevronDown className={cn('transition-transform', showAlts && 'rotate-180')} />
                  {showAlts ? '收起備案' : row.options.length > 1 ? `查看備案（${row.options.length - 1}）` : '新增自訂方案'}
                </Button>
                {showAlts && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="選擇方案">
                    {row.options.map((o, i) => {
                      const mine = o.id.startsWith('u-')
                      return (
                        <Button key={o.id} size="sm" variant={o.id === opt?.id ? 'default' : 'outline'} aria-pressed={o.id === opt?.id}
                          onClick={() => update(t => { const e = entryOf(t, entry.id); e.sel[selKey(item, row.mode)] = o.id; delete e.time; delete e.fixed; delete e.confirmed })}>
                          <span className="text-xs opacity-75">{mine ? '自訂' : i === 0 ? '主方案' : `備案 ${i}`}</span>{o.short || o.name}
                        </Button>
                      )
                    })}
                    <Button size="sm" variant="ghost" className="border border-dashed border-line" aria-expanded={adding} onClick={() => setAdding(a => !a)}><Plus />自訂</Button>
                  </div>
                )}
              </div>
            )}
            {item && adding && <CustomOptionForm onCancel={() => setAdding(false)} onSave={o => {
              update(t => { const e = entryOf(t, entry.id); e.extra = [...(e.extra ?? []), o]; e.sel[selKey(item, row.mode)] = o.id; delete e.time; delete e.fixed; delete e.confirmed })
              setAdding(false)
            }} />}

            {opt ? <OptionDetail kind={row.kind} o={opt} trip={trip} label={confirmed ? '已確定' : opt.id.startsWith('u-') ? '自訂方案' : optIdx === 0 ? '主方案' : `備案 ${optIdx}`} fallbackPlace={item?.place}
              onDelete={opt.id.startsWith('u-') ? () => update(t => { const e = entryOf(t, entry.id); e.extra = (e.extra ?? []).filter(x => x.id !== opt.id); for (const k of Object.keys(e.sel) as (keyof typeof e.sel)[]) if (e.sel[k] === opt.id) delete e.sel[k] }) : undefined} />
              : entry.custom && <CustomDetail row={row} trip={trip} />}

            <details className="group/adj rounded-lg border border-line" open={adjOpen} onToggle={e => setAdjOpen((e.target as HTMLDetailsElement).open)}>
              <summary className="flex min-h-[44px] cursor-pointer items-center gap-2 px-3 text-sm">
                <SlidersHorizontal className="size-4 text-mute" aria-hidden />調整
                <span className="truncate text-xs text-mute">{[row.kind !== 'transport' && `停留 ${stayNow} 分`, entry.actual != null && `${row.kind === 'hotel' ? '實際' : '自訂'}費用`, `${fmtShort(dayDate(trip.meta.startDate, entry.day))}`].filter(Boolean).join('・')}</span>
                <ChevronDown className="ml-auto size-4 text-mute transition-transform group-open/adj:rotate-180" aria-hidden />
              </summary>
              <div className="open-body space-y-4 border-t border-line p-3">
            {row.kind !== 'transport' && (
              <div className="flex flex-wrap items-end gap-2">
                <div className="grid gap-1">
                  <Label htmlFor={`s-${entry.id}`}>停留時間</Label>
                  <div className="flex items-center gap-1.5">
                    <Button variant="outline" size="sm" className="w-9 px-0" aria-label="停留時間減 15 分" onClick={() => update(t => { const x = entryOf(t, entry.id); x.stay = Math.max(0, (x.stay ?? stayNow) - 15) })}><Minus /></Button>
                    <Input id={`s-${entry.id}`} type="number" min={0} step={5} inputMode="numeric" className="h-9 w-20 text-center" key={`s${entry.stay ?? ''}`}
                      defaultValue={entry.stay ?? stayNow} onBlur={e => { const n = Math.max(0, Math.round(+e.target.value || 0)); if (n !== (entry.stay ?? stayNow)) update(t => { entryOf(t, entry.id).stay = n }) }} />
                    <span className="text-sm text-mute">分</span>
                    <Button variant="outline" size="sm" className="w-9 px-0" aria-label="停留時間加 15 分" onClick={() => update(t => { const x = entryOf(t, entry.id); x.stay = (x.stay ?? stayNow) + 15 })}><Plus /></Button>
                    {entry.stay != null && <Button variant="ghost" size="sm" className="text-mute" onClick={() => update(t => { delete entryOf(t, entry.id).stay })}>預設</Button>}
                  </div>
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-end gap-2">
              <div className="grid gap-1">
                <Label htmlFor={`a-${entry.id}`}>{row.kind === 'hotel' ? '實際費用' : '自訂費用'}</Label>
                <Input id={`a-${entry.id}`} type="number" min={0} inputMode="numeric" placeholder={`估算 ${money(row.kind === 'hotel' || entry.actualPer !== 'person' ? row.costPP * trip.people : row.costPP, cur)}`}
                  defaultValue={entry.actual ?? ''} key={`a${entry.actual ?? ''}`} className="h-10 w-36"
                  onBlur={e => { const v = e.target.value.trim(); const n = v === '' ? undefined : Math.max(0, Math.round(+v || 0)); if (n !== entry.actual) update(t => { const x = entryOf(t, entry.id); if (n == null) delete x.actual; else x.actual = n }) }} />
              </div>
              <label className="inline-flex h-10 items-center rounded-md border border-line bg-solid px-2 text-sm">
                <span className="sr-only">費用計算方式</span>
                <select value={entry.actualPer ?? 'group'} onChange={e => update(t => { entryOf(t, entry.id).actualPer = e.target.value as 'person' | 'group' })} className="bg-transparent outline-none">
                  <option value="group">全團總額</option><option value="person">每人</option>
                </select>
              </label>
              {entry.actual != null && <Button variant="ghost" size="sm" className="text-mute" onClick={() => update(t => { const x = entryOf(t, entry.id); delete x.actual; delete x.actualPer })}>改回估算</Button>}
            </div>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="調整">
              <Button variant="outline" size="sm" className="w-9 px-0" aria-label="和上一個項目交換時段" disabled={!prev} onClick={() => swap(prev)}><ArrowUp /></Button>
              <Button variant="outline" size="sm" className="w-9 px-0" aria-label="和下一個項目交換時段" disabled={!next} onClick={() => swap(next)}><ArrowDown /></Button>
              <Button variant="outline" size="sm" aria-pressed={row.skipped} onClick={() => update(t => { const e = entryOf(t, entry.id); e.skipped = !e.skipped })}>
                {row.skipped ? <><Eye />恢復</> : <><EyeOff />略過</>}
              </Button>
              <label className="relative inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-card px-2.5 text-sm">
                <CalendarDays className="size-4" aria-hidden /><span className="sr-only">移到日期</span>
                <select value={entry.day} onChange={e => update(t => { entryOf(t, entry.id).day = +e.target.value })} className="appearance-none bg-transparent pr-1 text-sm outline-none">
                  {Array.from({ length: nDays }, (_, i) => <option key={i} value={i}>{fmtShort(dayDate(trip.meta.startDate, i)) || `Day ${i + 1}`}</option>)}
                </select>
              </label>
              {entry.custom && <Button variant="danger" size="sm" className="w-9 px-0" aria-label="刪除自訂項目" onClick={() => setDel(true)}><Trash2 /></Button>}
            </div>
              </div>
            </details>
            <details className="group/note" open={!!entry.note}>
              <summary className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 text-sm text-mute hover:text-ink">
                <ChevronDown className="size-4 transition-transform group-open/note:rotate-180" aria-hidden />備註{entry.note ? '' : '（新增）'}
              </summary>
              <Textarea id={`n-${entry.id}`} aria-label="備註" defaultValue={entry.note} placeholder="例如：記得帶泳衣" className="mt-1" onBlur={e => e.target.value !== entry.note && update(t => { entryOf(t, entry.id).note = e.target.value.slice(0, 1000) })} />
            </details>
          </div>
        )}
        {!open && entry.note && <p className="mt-2 text-sm text-mute">備註：{entry.note}</p>}
      </div>
      <Confirm open={del} onOpenChange={setDel} title="刪除這個自訂項目？" body={row.title} confirmLabel="刪除" danger
        onConfirm={() => update(t => { t.plan = t.plan.filter(e => e.id !== entry.id) })} />
    </article>
  )
}

function OptionDetail({ o, trip, label, fallbackPlace, onDelete, kind }: { o: Option; trip: Trip; label: string; fallbackPlace?: string; onDelete?: () => void; kind: Row['kind'] }) {
  const [imgOk, setImgOk] = useState(true)
  const place = placeOf(trip.content, o.place ?? fallbackPlace)
  const cur = trip.content.currency
  const links = [...(o.links ?? [])]
  const q = o.place && place?.query ? place.query : o.sub || o.name
  const { data: ph, loading, error: phErr } = usePhotos(q, o.place ? place : undefined, kind !== 'transport')
  const mapHref = ph?.mapsUrl || (o.place && place ? gSearch(place) : gSearchName(q))
  return (
    <div className={cn('relative overflow-hidden rounded-lg border border-line bg-card', !!ph?.photos.length && 'sm:min-h-[240px]')}>
      {kind !== 'transport' && hasGoogleKey && (ph?.photos.length
        ? <><div className="sm:hidden"><PhotoStrip photos={ph.photos} alt={o.name} /></div><PhotoSide photos={ph.photos} alt={o.name} /></>
        : loading && <div className="aspect-[16/7] animate-pulse bg-soft sm:absolute sm:inset-y-0 sm:right-0 sm:aspect-auto sm:w-1/2 photo-side" aria-label="照片載入中" />)}
      <div className={cn('relative p-4', !!ph?.photos.length && 'sm:w-[52%]')}>
      {phErr && <p role="status" className="mb-2 text-xs text-warn">{phErr}</p>}
      {o.image && imgOk && !ph?.photos.length && <img src={o.image} alt={o.name} onError={() => setImgOk(false)} className="mb-3 aspect-[3/2] w-full rounded-md object-cover" />}
      <p className="eyebrow">{label}</p>
      <h3 className="mt-1 font-serif text-base leading-snug sm:text-lg">{o.name}</h3>
      {o.sub && <p className="text-sm text-mute">{o.sub}</p>}
      {o.summary && <p className="mt-2 text-sm leading-relaxed sm:text-[15px]">{o.summary}</p>}
      <dl className="mt-3 grid gap-1.5 text-sm">
        {(o.time || o.arrive || o.duration) && <Line k="時間"><span className="num">{o.time}{o.arrive && ` → ${o.arrive}`}</span>{o.duration && <span className="text-mute">・{o.duration}</span>}</Line>}
        {o.hours && <Line k="營業">{o.hours}</Line>}
        {o.cost && <Line k="費用"><span className="num">{money(o.cost.amount, cur)}</span> <span className="text-mute">{o.cost.per === 'group' ? '全團' : '每人'}{o.cost.note && `・${o.cost.note}`}</span></Line>}
        {ph?.rating != null && <Line k="Google"><GoogleRating rating={ph.rating} count={ph.ratingCount} href={mapHref} /></Line>}
        {kind !== 'transport' && hasGoogleKey && loading && ph?.rating == null && <Line k="Google"><span className="text-mute">評分載入中…</span></Line>}
        {o.rating && (o.rating.score || o.rating.source) && <Line k="評分"><span className="inline-flex items-center gap-1"><Star className="size-3.5" aria-hidden /><span className="num">{o.rating.score}</span></span>{o.rating.source && <span className="text-mute">（{o.rating.source}）</span>}</Line>}
      </dl>
      {!!o.details?.length && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">{o.details.map((d, i) => <li key={i}>{d}</li>)}</ul>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button asChild size="sm"><a href={mapHref} target="_blank" rel="noopener noreferrer"><MapPin />Google 地圖<span className="sr-only">（開新分頁）</span></a></Button>
        {kind !== 'transport' && <Button asChild size="sm" variant="outline"><a href={gPhotos(q)} target="_blank" rel="noopener noreferrer">更多照片<ExternalLink className="size-3" /><span className="sr-only">（開新分頁）</span></a></Button>}
        {links.map((l, i) => <ExtLink key={i} href={l.url}>{l.label}</ExtLink>)}
        {onDelete && <Button variant="link" size="sm" className="h-8 text-bad" onClick={onDelete}><Trash2 />刪除這個自訂方案</Button>}
      </div>
      </div>
    </div>
  )
}

function GoogleRating({ rating, count, href }: { rating: number; count?: number; href: string }) {
  const full = Math.round(rating * 2) / 2
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:underline" aria-label={`Google 評分 ${rating.toFixed(1)} 顆星${count ? `，${count} 則評論` : ''}（開新分頁）`}>
      <span className="num font-medium">{rating.toFixed(1)}</span>
      <span className="flex" aria-hidden>{[1, 2, 3, 4, 5].map(i => (
        <span key={i} className="relative inline-block size-3.5">
          <Star className="absolute inset-0 size-3.5 text-off" />
          {full >= i - 0.5 && <span className="absolute inset-0 overflow-hidden" style={{ width: full >= i ? '100%' : '50%' }}><Star className="size-3.5 fill-[var(--warn)] text-warn" /></span>}
        </span>
      ))}</span>
      {count != null && <span className="num text-mute">（{count.toLocaleString('en-US')}）</span>}
    </a>
  )
}

/** 寬螢幕：照片放在卡片右側空白，往左、上、下漸層融入底色；點一下換下一張 */
function PhotoSide({ photos, alt }: { photos: { url: string; by: string; byUrl?: string }[]; alt: string }) {
  const [i, setI] = useState(0)
  const [bad, setBad] = useState<Record<number, boolean>>({})
  const list = photos.map((p, k) => ({ ...p, k })).filter(p => !bad[p.k])
  if (!list.length) return null
  const p = list[i % list.length]
  return (
    <div className="absolute inset-y-0 right-0 hidden w-[58%] sm:block">
      <button type="button" className="photo-side block h-full w-full" onClick={() => setI(x => x + 1)}
        aria-label={list.length > 1 ? `${alt} 的照片 ${(i % list.length) + 1}/${list.length}，按一下看下一張` : `${alt} 的照片`}>
        <img key={p.url} src={p.url} alt="" loading="lazy" onError={() => setBad(b => ({ ...b, [p.k]: true }))} className="fade-in h-full w-full object-cover" />
      </button>
      <div className="pointer-events-none absolute bottom-2 right-3 flex items-center gap-2 text-[10px] text-mute">
        {list.length > 1 && <span className="flex gap-1" aria-hidden>{list.map((x, k) => <span key={x.k} className={cn('size-1.5 rounded-full', k === i % list.length ? 'bg-ink' : 'bg-off')} />)}</span>}
        {p.by && <span className="pointer-events-auto truncate">照片：{p.byUrl ? <a href={p.byUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">{p.by}</a> : p.by}・Google</span>}
      </div>
    </div>
  )
}

function PhotoStrip({ photos, alt }: { photos: { url: string; by: string; byUrl?: string }[]; alt: string }) {
  const [bad, setBad] = useState<Record<number, boolean>>({})
  const list = photos.map((p, i) => ({ ...p, i })).filter(p => !bad[p.i])
  if (!list.length) return null
  return (
    <div className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto" data-noswipe aria-label={`${alt} 的照片`}>
      {list.map(p => (
        <figure key={p.i} className={cn('m-0 shrink-0 snap-start', list.length > 1 ? 'w-[82%] sm:w-[62%]' : 'w-full')}>
          <img src={p.url} alt={`${alt}（${p.i + 1}）`} loading="lazy" onError={() => setBad(b => ({ ...b, [p.i]: true }))} className="fade-edges aspect-[3/2] w-full object-cover" />
          {p.by && <figcaption className="-mt-3 truncate px-4 text-[10px] text-mute">
            照片：{p.byUrl ? <a href={p.byUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">{p.by}</a> : p.by}・Google</figcaption>}
        </figure>
      ))}
    </div>
  )
}

function CustomDetail({ row, trip }: { row: Row; trip: Trip }) {
  const c = row.entry.custom!
  return (
    <div className="rounded-lg border border-line p-4 text-sm">
      {c.detail && <p className="text-[15px] leading-relaxed">{c.detail}</p>}
      <p className="num mt-2 text-mute">每人 {money(c.cost, trip.content.currency)}</p>
      <div className="mt-2 flex flex-wrap gap-x-4">
        <ExtLink href={row.place ? gSearch(row.place) : gSearchName(c.place || c.title)}>Google 地圖</ExtLink>
      </div>
    </div>
  )
}

function Line({ k, children }: { k: string; children: React.ReactNode }) {
  return <div className="flex gap-3"><dt className="w-12 shrink-0 text-mute">{k}</dt><dd className="min-w-0">{children}</dd></div>
}
export function ExtLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[32px] items-center gap-1 text-sm text-primary hover:underline">{children}<ExternalLink className="size-3" aria-hidden /><span className="sr-only">（開新分頁）</span></a>
}

function CustomOptionForm({ onSave, onCancel }: { onSave: (o: Option) => void; onCancel: () => void }) {
  const [f, setF] = useState({ name: '', place: '', cost: '', per: 'person' as 'person' | 'group', summary: '' })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value })
  return (
    <form className="grid gap-3 rounded-lg border border-dashed border-line p-4" onSubmit={e => {
      e.preventDefault(); if (!f.name.trim()) return
      const amount = Math.max(0, Math.round(+f.cost || 0))
      onSave({ id: 'u-' + uid(), name: f.name.trim().slice(0, 120), sub: f.place.trim().slice(0, 120) || undefined, summary: f.summary.slice(0, 600),
        cost: { amount, per: f.per } })
    }}>
      <p className="text-sm font-medium">自訂方案</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1"><Label htmlFor="co-name">名稱</Label><Input id="co-name" value={f.name} onChange={set('name')} required autoFocus /></div>
        <div className="grid gap-1"><Label htmlFor="co-place">地點（Google 地圖搜尋用）</Label><Input id="co-place" value={f.place} onChange={set('place')} /></div>
        <div className="grid gap-1"><Label htmlFor="co-cost">費用</Label><Input id="co-cost" type="number" min={0} inputMode="numeric" value={f.cost} onChange={set('cost')} /></div>
        <div className="grid gap-1"><Label htmlFor="co-per">計算方式</Label><Select id="co-per" value={f.per} onChange={set('per')}><option value="person">每人</option><option value="group">全團總額</option></Select></div>
      </div>
      <div className="grid gap-1"><Label htmlFor="co-sum">說明</Label><Textarea id="co-sum" value={f.summary} onChange={set('summary')} className="min-h-[60px]" /></div>
      <div className="flex justify-end gap-2"><Button variant="outline" size="sm" onClick={onCancel}>取消</Button><Button type="submit" size="sm">加入並選用</Button></div>
    </form>
  )
}

function DeparturePicker({ row, trip, est, onPick }: { row: Row; trip: Trip; est?: RowEst; onPick: (d: Departure) => void }) {
  const { list, loading, error, available } = useDepartures(trip, row, true)
  if (!available) return null
  const ready = est?.ready ? toMin(est.ready) : undefined
  const cur = row.entry.fixed?.dep ?? row.time
  const shown = (list ?? [])
  // 計畫時間附近：前 2 班、後 3 班
  const idx = Math.max(0, shown.findIndex(d => toMin(d.dep) >= toMin(cur)))
  const view = shown.slice(Math.max(0, idx - 2), idx + 4)
  return (
    <div className="rounded-lg border border-line bg-card p-3">
      <p className="mb-2 flex items-center justify-between text-sm font-medium">班次<span className="text-xs font-normal text-mute">Google 時刻表・點選切換</span></p>
      {loading && <p className="text-sm text-mute" role="status">查詢班次中…</p>}
      {error && <p className="text-sm text-warn" role="status">{error}</p>}
      <ul className="grid gap-1" role="radiogroup" aria-label="選擇班次">
        {view.map(d => {
          const sel = d.dep === cur
          const miss = ready != null && toMin(d.dep) < ready
          return (
            <li key={d.dep + d.lines.join()}>
              <button type="button" role="radio" aria-checked={sel} onClick={() => onPick(d)}
                className={cn('grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md border px-3 py-2 text-left text-sm',
                  sel ? 'border-primary bg-primary text-primary-fg' : 'border-line bg-solid hover:bg-soft', miss && !sel && 'opacity-55')}>
                <span className="num font-serif text-base">{d.dep}<span className="mx-1 opacity-60">→</span>{d.arr}</span>
                <span className="min-w-0 truncate text-xs opacity-80">{d.lines.join(' → ')}{d.transfers ? `・轉乘 ${d.transfers} 次` : ''}</span>
                <span className="num whitespace-nowrap text-xs opacity-80">{miss ? '趕不上' : durText(d.durMin)}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {!loading && !error && list && !list.length && <p className="text-sm text-mute">沒有查到班次</p>}
    </div>
  )
}
