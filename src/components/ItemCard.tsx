import { ArrowDown, ArrowUp, ChevronDown, Plus, EyeOff, Eye, ExternalLink, Star, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Option, Trip } from '@/lib/types'
import { KIND_SHORT } from '@/lib/types'
import { dayDate, fmtShort, gPhotos, gSearch, gSearchName, money, placeOf, selKey, type Row } from '@/lib/derive'
import { Button } from '@/components/ui/button'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { StatusPill } from '@/components/ui/status'
import { KindIcon } from './KindIcon'
import { Confirm } from './Confirm'
import { cn, uid } from '@/lib/utils'

interface Props {
  row: Row; trip: Trip; prev?: Row; next?: Row; nDays: number; open: boolean
  onToggle: () => void; update: (fn: (t: Trip) => void) => void
}

const entryOf = (t: Trip, id: string) => t.plan.find(e => e.id === id)!

export function ItemCard({ row, trip, prev, next, nDays, open, onToggle, update }: Props) {
  const { entry, item, opt } = row
  const cur = trip.content.currency
  const [del, setDel] = useState(false)
  const [adding, setAdding] = useState(false)
  const status = row.skipped ? { label: '略過', tone: 'off' as const } : opt?.status
  const optIdx = item && opt ? row.options.indexOf(opt) : 0
  const swap = (o?: Row) => o && update(t => { const a = entryOf(t, entry.id), b = entryOf(t, o.entry.id); a.time = o.time; b.time = row.time })
  const bodyId = `body-${entry.id}`

  return (
    <article id={`item-${entry.id}`} className={cn('fade-in grid grid-cols-[46px_minmax(0,1fr)] gap-x-2.5 border-b border-line py-4 sm:grid-cols-[64px_minmax(0,1fr)] sm:gap-x-4', row.skipped && 'opacity-60')}>
      <div className="num pt-0.5 font-serif text-base sm:text-lg">{row.time}</div>
      <div>
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={bodyId} className="flex w-full items-start justify-between gap-3 text-left">
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-xs text-mute">
              <KindIcon kind={row.kind} icon={opt?.icon} className="size-3.5" />{KIND_SHORT[row.kind]}
              {item && row.options.length > 1 && <span>・{row.options.length} 個方案</span>}
              {!item && <span>・自訂</span>}
            </span>
            <span className="mt-0.5 block font-serif text-[17px] leading-snug sm:text-[19px]">{row.title}</span>
            <span className="mt-0.5 block text-sm text-mute">{row.name !== row.title ? row.name : opt?.sub ?? ''}{opt?.short && opt.short !== row.name ? `・${opt.short}` : ''}</span>
            {status && <StatusPill className="mt-2" tone={status.tone} label={status.label} />}
          </span>
          <span className="flex shrink-0 items-center gap-1 pt-1">
            <span className="num text-right text-sm leading-tight">{money(row.costPP, cur)}<span className="text-xs text-mute"> /人</span>
              {entry.actual != null && <span className="block text-xs text-ok">實際 {money(entry.actual, cur)}</span>}</span>
            <ChevronDown className={cn('size-4 text-mute transition-transform', open && 'rotate-180')} aria-hidden />
          </span>
        </button>

        {open && (
          <div id={bodyId} className="mt-4 space-y-4">
            {item && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="選擇方案">
                {row.options.map((o, i) => {
                  const mine = o.id.startsWith('u-')
                  return (
                    <Button key={o.id} size="sm" variant={o.id === opt?.id ? 'default' : 'outline'} aria-pressed={o.id === opt?.id}
                      onClick={() => update(t => { const e = entryOf(t, entry.id); e.sel[selKey(item, row.mode)] = o.id; delete e.time })}>
                      <span className="text-xs opacity-75">{mine ? '自訂' : i === 0 ? '主方案' : `備案 ${i}`}</span>{o.short || o.name}
                    </Button>
                  )
                })}
                <Button size="sm" variant="ghost" className="border border-dashed border-line" aria-expanded={adding} onClick={() => setAdding(a => !a)}><Plus />自訂</Button>
              </div>
            )}
            {item && adding && <CustomOptionForm onCancel={() => setAdding(false)} onSave={o => {
              update(t => { const e = entryOf(t, entry.id); e.extra = [...(e.extra ?? []), o]; e.sel[selKey(item, row.mode)] = o.id; delete e.time })
              setAdding(false)
            }} />}

            {opt ? <OptionDetail o={opt} trip={trip} label={opt.id.startsWith('u-') ? '自訂方案' : optIdx === 0 ? '主方案' : `備案 ${optIdx}`} fallbackPlace={item?.place}
              onDelete={opt.id.startsWith('u-') ? () => update(t => { const e = entryOf(t, entry.id); e.extra = (e.extra ?? []).filter(x => x.id !== opt.id); for (const k of Object.keys(e.sel) as (keyof typeof e.sel)[]) if (e.sel[k] === opt.id) delete e.sel[k] }) : undefined} />
              : entry.custom && <CustomDetail row={row} trip={trip} />}

            {row.kind === 'hotel' && (
              <div className="grid gap-1 sm:max-w-xs">
                <Label htmlFor={`a-${entry.id}`}>實際費用（全團總額）</Label>
                <Input id={`a-${entry.id}`} type="number" min={0} inputMode="numeric" placeholder="訂好後填，取代估算" defaultValue={entry.actual ?? ''} key={`a${entry.actual ?? ''}`}
                  onBlur={e => { const v = e.target.value.trim(); const n = v === '' ? undefined : Math.max(0, Math.round(+v || 0)); if (n !== entry.actual) update(t => { const x = entryOf(t, entry.id); if (n == null) delete x.actual; else x.actual = n }) }} />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="grid gap-1">
                <Label htmlFor={`t-${entry.id}`}>時間</Label>
                <Input id={`t-${entry.id}`} type="time" value={row.time} onChange={e => e.target.value && update(t => { entryOf(t, entry.id).time = e.target.value })} />
              </div>
              <div className="grid gap-1">
                <Label htmlFor={`d-${entry.id}`}>日期</Label>
                <Select id={`d-${entry.id}`} value={entry.day} onChange={e => update(t => { entryOf(t, entry.id).day = +e.target.value })}>
                  {Array.from({ length: nDays }, (_, i) => <option key={i} value={i}>{fmtShort(dayDate(trip.meta.startDate, i)) || `Day ${i + 1}`}</option>)}
                </Select>
              </div>
              <div className="col-span-2 flex items-end gap-1.5">
                <Button variant="outline" size="icon" aria-label="和上一個項目交換時段" disabled={!prev} onClick={() => swap(prev)}><ArrowUp /></Button>
                <Button variant="outline" size="icon" aria-label="和下一個項目交換時段" disabled={!next} onClick={() => swap(next)}><ArrowDown /></Button>
                <Button variant="outline" aria-pressed={row.skipped} onClick={() => update(t => { const e = entryOf(t, entry.id); e.skipped = !e.skipped })}>
                  {row.skipped ? <><Eye />恢復</> : <><EyeOff />略過</>}
                </Button>
                {entry.custom && <Button variant="danger" size="icon" aria-label="刪除自訂項目" onClick={() => setDel(true)}><Trash2 /></Button>}
              </div>
            </div>
            <div className="grid gap-1">
              <Label htmlFor={`n-${entry.id}`}>備註</Label>
              <Textarea id={`n-${entry.id}`} defaultValue={entry.note} placeholder="例如：記得帶泳衣" onBlur={e => e.target.value !== entry.note && update(t => { entryOf(t, entry.id).note = e.target.value.slice(0, 1000) })} />
            </div>
          </div>
        )}
        {!open && entry.note && <p className="mt-2 text-sm text-mute">備註：{entry.note}</p>}
      </div>
      <Confirm open={del} onOpenChange={setDel} title="刪除這個自訂項目？" body={row.title} confirmLabel="刪除" danger
        onConfirm={() => update(t => { t.plan = t.plan.filter(e => e.id !== entry.id) })} />
    </article>
  )
}

function OptionDetail({ o, trip, label, fallbackPlace, onDelete }: { o: Option; trip: Trip; label: string; fallbackPlace?: string; onDelete?: () => void }) {
  const [imgOk, setImgOk] = useState(true)
  const place = placeOf(trip.content, o.place ?? fallbackPlace)
  const cur = trip.content.currency
  const links = [...(o.links ?? [])]
  return (
    <div className="rounded-lg border border-line p-4">
      {o.image && imgOk && <img src={o.image} alt={o.name} onError={() => setImgOk(false)} className="mb-3 aspect-[3/2] w-full rounded-md object-cover" />}
      <p className="eyebrow">{label}</p>
      <h3 className="mt-1 font-serif text-base leading-snug sm:text-lg">{o.name}</h3>
      {o.sub && <p className="text-sm text-mute">{o.sub}</p>}
      {o.summary && <p className="mt-2 text-sm leading-relaxed sm:text-[15px]">{o.summary}</p>}
      <dl className="mt-3 grid gap-1.5 text-sm">
        {(o.time || o.arrive || o.duration) && <Line k="時間"><span className="num">{o.time}{o.arrive && ` → ${o.arrive}`}</span>{o.duration && <span className="text-mute">・{o.duration}</span>}</Line>}
        {o.hours && <Line k="營業">{o.hours}</Line>}
        {o.cost && <Line k="費用"><span className="num">{money(o.cost.amount, cur)}</span> <span className="text-mute">{o.cost.per === 'group' ? '全團' : '每人'}{o.cost.note && `・${o.cost.note}`}</span></Line>}
        {o.rating && (o.rating.score || o.rating.source) && <Line k="評分"><span className="inline-flex items-center gap-1"><Star className="size-3.5" aria-hidden /><span className="num">{o.rating.score}</span></span>{o.rating.source && <span className="text-mute">（{o.rating.source}）</span>}</Line>}
      </dl>
      {!!o.details?.length && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">{o.details.map((d, i) => <li key={i}>{d}</li>)}</ul>}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        {links.map((l, i) => <ExtLink key={i} href={l.url}>{l.label}</ExtLink>)}
        <ExtLink href={place ? gSearch(place) : gSearchName(o.sub || o.name)}>Google 地圖</ExtLink>
        <ExtLink href={gPhotos(place?.query || o.sub || o.name)}>實景照片</ExtLink>
        {onDelete && <Button variant="link" size="sm" className="h-8 text-bad" onClick={onDelete}><Trash2 />刪除這個自訂方案</Button>}
      </div>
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
  return <div className="flex gap-3"><dt className="w-10 shrink-0 text-mute">{k}</dt><dd className="min-w-0">{children}</dd></div>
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
