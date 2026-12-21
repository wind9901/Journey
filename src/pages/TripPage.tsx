import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Archive, BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, Cloud, Route, SunMoon, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSun, ExternalLink, FileJson, FileText, Map as MapIcon, MoreHorizontal, Pencil, Plus, RotateCcw, Snowflake, Sparkles, Smartphone, Sun, Sunrise, Sunset } from 'lucide-react'
import type { Mode, Trip } from '@/lib/types'
import { MODE_LABEL } from '@/lib/types'
import { tripFromImport, useStore } from '@/lib/store'
import { buildPlan, costs, money, dateRange, dayCount, dayDate, dayHasModes, dayRoutes, fmtShort, fmtWeek, gDir, modeOf, rows } from '@/lib/derive'
import { exportJson, exportKml, fileBase } from '@/lib/exporter'
import { saveFile } from '@/lib/platform'
import { toast } from '@/lib/toast'
import { useWeather, weatherLabel } from '@/lib/weather'
import { fromMin, stopsCascade, toMin, useDayEstimates } from '@/lib/routes'
import type { ParsedImport } from '@/lib/parse'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useTheme } from '@/lib/theme'
import { useSync } from '@/lib/sync'
const THEME_LABEL = { system: '跟隨系統', light: '淺色', dark: '深色' } as const
const SYNC_LABEL = { off: '未連線', pending: '等待同步', syncing: '同步中', synced: '已同步', 'needs-auth': '需重新連線', error: '失敗' } as const
import { StatusPill } from '@/components/ui/status'
import { AppHeader } from '@/components/AppHeader'
import { RouteMap } from '@/components/RouteMap'
import { CostPanel } from '@/components/CostPanel'
import { Checklist } from '@/components/Checklist'
import { ItemCard } from '@/components/ItemCard'
import { AddItemDialog } from '@/components/AddItemDialog'
import { LegConnector } from '@/components/LegConnector'
import { DayCover } from '@/components/DayCover'
import { AiDialog } from '@/components/AiDialog'
import { GeminiBar } from '@/components/GeminiBar'
import { openGemini } from '@/lib/gemini'
import { buildPrompt } from '@/lib/prompt'
import { rentalMarks } from '@/lib/derive'
import { Confirm } from '@/components/Confirm'
import { cn } from '@/lib/utils'

export function TripPage() {
  const { id } = useParams()
  const trip = useStore(s => s.trips.find(t => t.id === id))
  if (!trip) return (
    <>
      <AppHeader title="找不到旅程" />
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="font-serif text-xl">找不到這個旅程</p>
        <Button asChild variant="outline" className="mt-4"><Link to="/">回到首頁</Link></Button>
      </div>
    </>
  )
  return <TripView trip={trip} />
}

function WxIcon({ code, className = 'size-4' }: { code: number; className?: string }) {
  const I = code === 0 ? Sun : code <= 2 ? CloudSun : code === 3 ? Cloud : code <= 48 ? CloudFog : code <= 57 ? CloudDrizzle
    : code <= 67 ? CloudRain : code <= 77 ? Snowflake : code <= 82 ? CloudRain : code <= 86 ? Snowflake : CloudLightning
  return <I className={className} aria-hidden />
}

function TripView({ trip }: { trip: Trip }) {
  const store = useStore()
  const nav = useNavigate()
  const loc = useLocation()
  const update = useCallback((fn: (t: Trip) => void) => store.update(trip.id, fn), [store, trip.id])
  const n = dayCount(trip)
  const [day, setDay] = useState(0)
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [aiOpen, setAiOpen] = useState(() => !!(loc.state as { openAi?: boolean } | null)?.openAi && !trip.content.items.length)
  const [addOpen, setAddOpen] = useState(false)
  const [restore, setRestore] = useState(false)
  const [scrollTo, setScrollTo] = useState<string | null>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  const d = Math.min(day, n - 1)
  const wx = useWeather(trip)
  const [cascade, setCascade] = useState(() => { try { return localStorage.getItem('trip-notes-cascade') !== '0' } catch { return true } })
  /** 趕不上大眾運輸：把這班車之前（到上一班大眾運輸為止）的行程全部提前 */
  const pullEarlier = (idx: number, m: number) => {
    const before: string[] = []
    for (let j = idx - 1; j >= 0; j--) {
      const r = dayRows[j]
      if (stopsCascade(r)) break
      before.push(r.entry.id)
    }
    update(t => { before.forEach(id => {
      const e = t.plan.find(x => x.id === id); const r = dayRows.find(x => x.entry.id === id); if (!e || !r) return
      // 固定目前的停留時間，避免提前後空檔變大、停留時間跟著變長
      const x = est[id]
      if (r.kind !== 'transport' && e.stay == null && x?.estEnd) e.stay = (toMin(x.estEnd) - toMin(x.estStart ?? r.time) + 1440) % 1440
      e.time = fromMin(Math.max(0, toMin(x?.estStart ?? r.time) - m))
    }) })
    toast(`前面 ${before.length} 個項目提前 ${m} 分`)
  }
  const toggleCascade = (v: boolean) => { setCascade(v); try { localStorage.setItem('trip-notes-cascade', v ? '1' : '0') } catch { /* ignore */ } }
  const { est, legs, error: etaErr } = useDayEstimates(trip, Math.min(day, n - 1))

  useEffect(() => { if ((loc.state as { openAi?: boolean } | null)?.openAi) nav(loc.pathname, { replace: true, state: null }) }, []) // eslint-disable-line
  useEffect(() => {
    tabsRef.current?.querySelector<HTMLElement>(`#tab-${d}`)?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [d])
  useEffect(() => {
    if (!scrollTo) return
    const el = document.getElementById(`item-${scrollTo}`)
    if (el) {
      const head = document.querySelector('header')?.getBoundingClientRect().height ?? 120
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - head - 8, behavior: 'smooth' })
      el.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
    }
    setScrollTo(null)
  }, [scrollTo])

  const all = useMemo(() => rows(trip), [trip])
  const dayRows = all.filter(r => r.day === d)
  const routes = useMemo(() => dayRoutes(trip), [trip])
  const pick = useCallback((rowId: string, dd: number) => { setDay(dd); setOpen(o => ({ ...o, [rowId]: true })); setScrollTo(rowId) }, [])
  const selectDay = (i: number) => {
    setDay(i)
    const panel = document.getElementById('daypanel'), head = document.querySelector('header')?.getBoundingClientRect().height ?? 120
    if (panel && panel.getBoundingClientRect().top < head) window.scrollTo({ top: panel.getBoundingClientRect().top + window.scrollY - head - 8 })
  }
  // 左右滑動切換日期
  const touch = useRef<{ x: number; y: number; t: number } | null>(null)
  const [slide, setSlide] = useState<'l' | 'r' | null>(null)
  const goDay = (i: number, dir: 'l' | 'r') => { if (i < 0 || i >= n) return; setSlide(dir); selectDay(i) }
  const onTouchStart = (e: React.TouchEvent) => {
    const el = e.target as HTMLElement
    if (el.closest('input,textarea,select,[data-noswipe]') || e.touches.length > 1) { touch.current = null; return }
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const s0 = touch.current; touch.current = null
    if (!s0) return
    const dx = e.changedTouches[0].clientX - s0.x, dy = e.changedTouches[0].clientY - s0.y
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5 || Date.now() - s0.t > 800) return
    if (dx < 0) goDay(d + 1, 'l'); else goDay(d - 1, 'r')
  }
  const onTabKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const i = Math.max(0, Math.min(n - 1, d + (e.key === 'ArrowRight' ? 1 : -1)))
    selectDay(i); setTimeout(() => document.getElementById(`tab-${i}`)?.focus(), 0)
  }
  const dt = dayDate(trip.meta.startDate, d)
  const info = trip.content.days[d] ?? { title: '', tips: [] }
  const ed = trip.dayEdits[d] ?? {}
  const mode = modeOf(trip, d)
  const showMode = dayHasModes(trip, d)
  const w = wx.status !== 'off' ? wx.days[d] : undefined
  const sunrise = w?.sunrise ?? info.sunrise, sunset = w?.sunset ?? info.sunset

  const marks = useMemo(() => rentalMarks(trip), [trip])
  const goGemini = () => {
    const r = openGemini(buildPrompt(trip.meta, trip.people), trip.id)
    if (!r.opened) toast('瀏覽器擋住了新分頁，請允許彈出視窗')
    r.copied.then(ok => toast(ok ? '已複製提示詞，Gemini 若沒自動帶入就直接貼上' : '無法自動複製，請改用「交給 AI 規劃」'))
  }
  const importGemini = (p: ParsedImport) => {
    if (!trip.content.items.length) return onImport(p)
    const t = tripFromImport(p)
    t.meta = { ...trip.meta, name: `${trip.meta.name.replace(/（[^）]*版）$/, '')}（Gemini版）` }
    t.people = trip.people; t.dayModes = [...trip.dayModes]; t.mode = trip.mode
    store.add(t); nav(`/trip/${t.id}`); toast(`已另存成「${t.meta.name}」`)
  }
  const onImport = (p: ParsedImport) => { store.setContent(trip.id, p); setDay(0); setOpen({}); toast('已匯入 AI 規劃') }
  const doExport = async (kind: 'kml' | 'json' | 'backup') => {
    const r = kind === 'backup'
      ? await saveFile(fileBase(trip) + '.backup.json', JSON.stringify({ format: 'tabilog-backup', version: 1, trip }), 'application/json')
      : kind === 'kml'
      ? await saveFile(fileBase(trip) + '.kml', exportKml(trip), 'application/vnd.google-earth.kml+xml')
      : await saveFile(fileBase(trip) + '.json', exportJson(trip), 'application/json')
    toast(r === 'saved' ? (kind === 'kml' ? '已匯出 KML：到 Google 我的地圖 → 建立新地圖 → 匯入' : '已匯出 JSON') : r === 'declined' ? '已取消下載' : '這裡無法下載檔案', r === 'saved' ? 'ok' : 'bad')
  }
  const dayLink = gDir((routes[d] ?? []).map(p => p.place), mode)

  const tabs = (
    <div ref={tabsRef} role="tablist" aria-label="日期" onKeyDown={onTabKey} className="no-scrollbar mx-auto flex max-w-[1320px] gap-0.5 overflow-x-auto px-2 sm:px-5">
      {Array.from({ length: n }, (_, i) => {
        const di = dayDate(trip.meta.startDate, i)
        const title = trip.dayEdits[i]?.title ?? trip.content.days[i]?.title
        const wi = wx.status !== 'off' ? wx.days[i] : undefined
        return (
          <button key={i} role="tab" id={`tab-${i}`} aria-selected={i === d} aria-controls="daypanel" tabIndex={i === d ? 0 : -1} type="button" onClick={() => selectDay(i)}
            className={cn('shrink-0 border-b-2 px-2.5 pb-2 pt-0.5 text-left transition-colors sm:px-3', i === d ? 'border-ink' : 'border-transparent text-mute hover:text-ink')}>
            <span className="num flex items-center gap-1.5 font-serif text-base leading-tight sm:text-lg">
              {fmtShort(di) || `Day ${i + 1}`}
              {di && di.toDateString() === new Date().toDateString() && <span className="size-1.5 rounded-full bg-accent" aria-label="今天" />}
              {wi && <span className="flex items-center gap-0.5 font-sans text-[11px] text-mute"><WxIcon code={wi.code} className="size-3.5" />{wi.tmax}°</span>}
            </span>
            <span className="block max-w-[150px] truncate text-[11px] sm:max-w-[180px] sm:text-xs">{[fmtWeek(di), title].filter(Boolean).join('・')}</span>
          </button>
        )
      })}
    </div>
  )

  const [asideOpen, setAsideOpen] = useState(false)
  const costPP = costs(trip).pp
  const hiddenChecks = new Set(trip.hiddenChecks ?? [])
  const checkIds = [...trip.content.checklist.filter(c => !hiddenChecks.has(c.id)).map(c => c.id), ...trip.extraChecks.map(c => c.id)]
  const checkAll = checkIds.length, checkDone = checkIds.filter(i => trip.checks[i]).length
  const themeMode = useTheme(x => x.mode)
  const cycleTheme = () => { const order = ['system', 'light', 'dark'] as const; useTheme.getState().set(order[(order.indexOf(themeMode) + 1) % 3]) }
  const syncStatus = useSync(x => x.status)
  const dayButtons = (<>
    {dayLink && <Button asChild size="sm" variant="outline"><a href={dayLink} target="_blank" rel="noopener noreferrer"><Route />當天路線<span className="sr-only">（Google 地圖，開新分頁）</span></a></Button>}
    {showMode && (
      <div role="group" aria-label={`第 ${d + 1} 天交通方式`} className="inline-flex overflow-hidden rounded-md border border-line">
        {(['car', 'transit'] as Mode[]).map(m => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => update(t => { const a = [...(t.dayModes ?? [])]; while (a.length < n) a.push(t.mode); a[d] = m; t.dayModes = a })}
            className={cn('press h-9 px-3 text-sm', mode === m ? 'bg-primary text-primary-fg' : 'hover:bg-soft')}>{MODE_LABEL[m]}</button>
        ))}
      </div>
    )}
  </>)
  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="更多動作"><MoreHorizontal /></Button></DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onSelect={() => nav(`/read/${trip.id}`)}><BookOpen />閱讀模式</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => nav(`/widget?trip=${encodeURIComponent(trip.id)}`)}><Smartphone />iPhone 小工具</DropdownMenuItem>
        <DropdownMenuItem onSelect={goGemini}><Sparkles />用 Gemini 規劃</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setAiOpen(true)}><Sparkles />交給其他 AI／手動貼上</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => nav(`/edit/${trip.id}`)}><Pencil />修改需求</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => doExport('kml')}><MapIcon />匯出 KML（Google 我的地圖）</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => nav(`/print/${trip.id}`)}><FileText />匯出 PDF／列印</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => doExport('json')}><FileJson />匯出 JSON（分享）</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => doExport('backup')}><FileJson />完整備份此旅程</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => nav('/data?trip=' + encodeURIComponent(trip.id))}><Archive />版本紀錄與資料管理</DropdownMenuItem>
        {!!trip.content.items.length && <DropdownMenuItem onSelect={() => setRestore(true)}><RotateCcw />還原規劃</DropdownMenuItem>}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={e => { e.preventDefault(); toggleCascade(!cascade) }} role="menuitemcheckbox" aria-checked={cascade}>
          <span className="grid size-4 place-items-center">{cascade && <Check />}</span>改時間時，後面一起移動
        </DropdownMenuItem>
        <DropdownMenuItem className="sm:hidden" onSelect={e => { e.preventDefault(); cycleTheme() }}><SunMoon />主題：{THEME_LABEL[themeMode]}</DropdownMenuItem>
        {import.meta.env.VITE_ROUTER !== 'memory' && <DropdownMenuItem className="sm:hidden" onSelect={() => { const st = useSync.getState(); if (st.status === 'off' || st.status === 'needs-auth') void st.connect(); else void st.syncNow() }}><Cloud />雲端同步：{SYNC_LABEL[syncStatus]}</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <>
      <AppHeader compact title={trip.meta.name} sub={dateRange(trip.meta.startDate, n)} right={<><Button variant="ghost" size="icon" aria-label="閱讀模式" title="閱讀模式" onClick={() => nav(`/read/${trip.id}`)}><BookOpen /></Button>{menu}</>} below={tabs} />
      <div className="mx-auto grid max-w-[1320px] lg:grid-cols-[380px_minmax(0,1fr)]">
        {/* 左欄（手機在上）：花費、待預約、地圖 */}
        <aside className="border-b border-line px-4 sm:px-6 lg:border-b-0 lg:border-r lg:py-7">
          <button type="button" onClick={() => setAsideOpen(v => !v)} aria-expanded={asideOpen} aria-controls="aside-body"
            className="press flex min-h-[52px] w-full items-center gap-3 py-2 text-left text-sm lg:hidden">
            <span className="num font-serif text-lg font-bold">{money(costPP, trip.content.currency)}</span><span className="text-xs text-mute">/人</span>
            <span className="text-line" aria-hidden>|</span>
            <span className="text-mute">待預約 <span className="num text-ink">{checkDone}/{checkAll}</span></span>
            <span className="text-line" aria-hidden>|</span>
            <span className="text-mute">地圖</span>
            <ChevronDown className={cn('ml-auto size-4 text-mute transition-transform', asideOpen && 'rotate-180')} aria-hidden />
          </button>
          <div id="aside-body" className={cn('content-start gap-5 pb-5 lg:grid lg:pb-0', asideOpen ? 'open-body grid' : 'hidden')}>
          <CostPanel trip={trip} update={update} />
          <Checklist trip={trip} update={update} />
          <div>
            <RouteMap trip={trip} activeDay={d} onPick={pick} />
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 text-xs sm:text-sm">
              <span className="text-mute">第 {d + 1} 天路線・點編號跳到項目</span>
              {dayLink && <a href={dayLink} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[32px] items-center gap-1 text-primary hover:underline">Google 地圖開啟<ExternalLink className="size-3" aria-hidden /><span className="sr-only">（開新分頁）</span></a>}
            </div>
          </div>
          </div>
        </aside>

        {/* 每日行程 */}
        <section id="daypanel" role="tabpanel" aria-labelledby={`tab-${d}`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
          key={`day-${d}`} onAnimationEnd={() => setSlide(null)}
          className={cn('touch-pan-y px-4 pb-10 pt-5 sm:px-6 lg:pt-7', slide === 'l' && 'slide-l', slide === 'r' && 'slide-r')}>
          <DayCover trip={trip} day={d} weather={w ? `${weatherLabel(w.code)} ${w.tmax}°／${w.tmin}°` : undefined} className="mb-3" />
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
              <label htmlFor="day-title" className="sr-only">當日標題</label>
              <Input id="day-title" key={`t${d}${trip.id}`} defaultValue={ed.title ?? info.title} placeholder="當日標題，例如：札幌 → 釧路"
                onBlur={e => { const v = e.target.value.trim(); if (v !== (ed.title ?? info.title)) update(t => { t.dayEdits[d] = { ...t.dayEdits[d], title: v } }) }}
                className="h-11 border-transparent px-0 font-serif text-xl hover:border-line focus:px-3 sm:text-2xl" />
            </div>
            <div className="hidden items-center gap-1.5 sm:mt-1 sm:flex">{dayButtons}</div>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-mute sm:text-sm">
            {dt && <span className="num">{fmtShort(dt)}（{fmtWeek(dt).slice(1)}）</span>}
            {!showMode && <span>{MODE_LABEL[mode]}</span>}
            {sunrise && <span className="num inline-flex items-center gap-1"><Sunrise className="size-4" aria-hidden /><span className="sr-only">日出</span>{sunrise}</span>}
            {sunset && <span className="num inline-flex items-center gap-1"><Sunset className="size-4" aria-hidden /><span className="sr-only">日落</span>{sunset}</span>}
            {w && <span className="num inline-flex items-center gap-1 text-ink"><WxIcon code={w.code} />{weatherLabel(w.code)} {w.tmax}° / {w.tmin}°{w.pop != null && <span className="text-mute">・降水 {w.pop}%</span>}</span>}
            {wx.status === 'loading' && !w && <span>天氣更新中…</span>}
            {wx.status === 'error' && <span>目前無法取得天氣預報</span>}
            <span className="inline-flex items-center gap-1">
              <label htmlFor="day-night" className="whitespace-nowrap">住</label>
              <Input id="day-night" key={`n${d}${trip.id}`} defaultValue={ed.night ?? info.night ?? ''} placeholder="當晚住宿地"
                onBlur={e => { const v = e.target.value.trim(); if (v !== (ed.night ?? info.night ?? '')) update(t => { t.dayEdits[d] = { ...t.dayEdits[d], night: v } }) }}
                className="h-8 w-36 border-transparent px-1 text-xs hover:border-line sm:text-sm" />
            </span>
          </div>
          <div className="mt-2.5 flex items-center gap-1.5 sm:hidden">{dayButtons}</div>
          {etaErr && <p role="status" className="mt-1 text-xs text-warn">{etaErr}</p>}
          {dayRows.some(r => est[r.entry.id]?.estStart && !r.skipped) && (
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md tone-warn px-3 py-2 text-xs sm:text-sm">
              <span className="flex-1">加上移動與停留時間後，有些項目會比原本晚，黃色時間是順延後的預估。</span>
              <Button size="sm" variant="outline" onClick={() => { update(t => { dayRows.forEach(r => { const x = est[r.entry.id]?.estStart; if (x && !r.skipped && !r.entry.fixed && !r.entry.confirmed) { const e = t.plan.find(p => p.id === r.entry.id); if (e) e.time = x } }) }); toast('已套用順延後的時間') }}>套用到行程</Button>
            </div>
          )}
          {w && <p className="mt-0.5 text-[11px] text-mute">天氣預報每天更新（Open-Meteo）</p>}
          {!!info.tips.length && <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="提醒">{info.tips.map((t, i) => <li key={i}><StatusPill tone="info" label={t} wrap /></li>)}</ul>}

          {!trip.content.items.length && !dayRows.length ? (
            <div className="mt-8 grid place-items-center gap-3 rounded-lg border border-dashed border-line px-6 py-12 text-center">
              <p className="font-serif text-lg">還沒有行程</p>
              <p className="max-w-sm text-sm text-mute">把需求交給 AI 規劃，每個交通、景點、用餐、住宿都會附上備案。</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={goGemini}><Sparkles />用 Gemini 規劃</Button>
                <Button variant="outline" onClick={() => setAiOpen(true)}>其他 AI／手動貼上</Button>
              </div>
            </div>
          ) : (
            <div className="timeline mt-4">
              {dayRows.map((r, i) => (
                <Fragment key={r.entry.id}>
                  {legs[r.entry.id] && <LegConnector leg={legs[r.entry.id]} late={!!est[r.entry.id]?.estStart} />}
                  <ItemCard row={r} trip={trip} est={est[r.entry.id]} prev={dayRows[i - 1]} next={dayRows[i + 1]} nDays={n}
                    after={dayRows.slice(i + 1)} cascade={cascade}
                    onPullEarlier={m => pullEarlier(i, m)} rental={marks[r.entry.id]}
                    open={!!open[r.entry.id]} onToggle={() => setOpen(o => ({ ...o, [r.entry.id]: !o[r.entry.id] }))} update={update} />
                </Fragment>
              ))}
              {!dayRows.length && <p className="py-8 text-sm text-mute">這天沒有項目</p>}
            </div>
          )}
          <div className="mt-4">
            <Button variant="outline" onClick={() => setAddOpen(true)}><Plus />新增項目</Button>
          </div>
          <nav aria-label="切換日期" className="mt-8 flex items-center justify-between gap-2 border-t border-line pt-4 text-sm">
            {d > 0 ? <Button variant="ghost" onClick={() => goDay(d - 1, 'r')}><ChevronLeft />{fmtShort(dayDate(trip.meta.startDate, d - 1)) || `Day ${d}`}</Button> : <span />}
            <span className="text-xs text-mute lg:hidden">左右滑動切換日期</span>
            {d < n - 1 ? <Button variant="ghost" onClick={() => goDay(d + 1, 'l')}>{fmtShort(dayDate(trip.meta.startDate, d + 1)) || `Day ${d + 2}`}<ChevronRight /></Button> : <span />}
          </nav>
        </section>
      </div>

      <AiDialog trip={trip} open={aiOpen} onOpenChange={setAiOpen} onImport={onImport} onImportNew={(p, label) => {
        const t = tripFromImport(p)
        t.meta = { ...trip.meta, name: `${trip.meta.name.replace(/（[^）]*版）$/, '')}（${label}版）` }
        t.people = trip.people; t.dayModes = [...trip.dayModes]; t.mode = trip.mode
        store.add(t); nav(`/trip/${t.id}`); toast(`已另存成「${t.meta.name}」`)
      }} />
      <GeminiBar trip={trip} onImport={importGemini} onOpenDialog={() => setAiOpen(true)} />
      <AddItemDialog open={addOpen} onOpenChange={setAddOpen} day={d} update={update} onAdded={id => { setOpen(o => ({ ...o, [id]: true })); setScrollTo(id) }} />
      <Confirm open={restore} onOpenChange={setRestore} title="還原成 AI 規劃的版本？" body="你選的方案、自訂方案、改過的時間、實際費用、略過、備註與自訂項目都會清掉。" confirmLabel="還原" danger
        onConfirm={() => { store.update(trip.id, t => { t.plan = buildPlan(t.content); t.dayEdits = {}; t.hiddenChecks = [] }, 'reset'); setOpen({}); toast('已還原') }} />
    </>
  )
}
