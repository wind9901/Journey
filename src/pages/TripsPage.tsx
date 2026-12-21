import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Smartphone, Copy, FileUp, MoreHorizontal, Plus, Trash2, Archive, Search, MapPin, Users, Route, ArrowRight, BookOpen } from 'lucide-react'
import type { Trip } from '@/lib/types'
import { uid, cn } from '@/lib/utils'
import { useStore, tripFromImport, validTrip, migrate } from '@/lib/store'
import { costs, dateRange, dayDate, money, rows } from '@/lib/derive'
import { hasGoogleKey, usePhotos } from '@/lib/gmaps'
import { kanjiNum } from '@/components/DayCover'
import type { Place } from '@/lib/types'
import { parseTripJson } from '@/lib/parse'
import { Button } from '@/components/ui/button'
import { Label, Textarea } from '@/components/ui/input'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Confirm } from '@/components/Confirm'
import { TripMiniMap } from '@/components/TripMiniMap'
import { RailPrint } from '@/components/RailPrint'
import { SyncButton } from '@/components/SyncButton'
import { ThemeButton } from '@/components/ThemeButton'
import { DriveImportButton, driveImportAvailable } from '@/components/DriveImportButton'
import { toast } from '@/lib/toast'

const TRANS = { car: '自駕', transit: '大眾運輸', both: '自駕／大眾運輸' }

export function TripsPage() {
  const trips = useStore(s => s.trips)
  const [imp, setImp] = useState(false)
  const [query, setQuery] = useState('')
  const matches = trips.filter(t => [t.meta.name, t.meta.destination, t.meta.startDate].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => b.updatedAt - a.updatedAt)
  return <>
    <header className="app-header border-b border-line">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-1 px-4 sm:h-[76px] sm:px-6">
        <div className="mr-auto flex items-center gap-2 font-serif text-xl font-bold tracking-wider sm:text-2xl">
          <span className="seal" aria-hidden>旅</span>たびログ
        </div>
        <ThemeButton />
        {import.meta.env.VITE_ROUTER !== 'memory' && <SyncButton />}
        <Button asChild variant="ghost" className="px-2 sm:px-4">
          <Link to="/data" aria-label="資料管理"><Archive /><span className="hidden min-[365px]:inline">資料管理</span></Link>
        </Button>
      </div>
    </header>
    <div className="mx-auto max-w-6xl px-4 pb-12 pt-5 sm:px-6 sm:pt-8">
      <section className="journal-banner">
        <RailPrint />
        <div className="relative">
          <p className="text-[11px] font-semibold tracking-[.28em] text-accent" lang="en">TRAVEL JOURNAL</p>
          <h1 className="my-3 font-serif text-[32px] font-bold leading-tight tracking-wider sm:mb-6 sm:text-[42px]">我的旅程</h1>
          <div className="flex gap-2">
            <Button asChild className="px-3 sm:px-5"><Link to="/new"><Plus />新增旅程</Link></Button>
            <Button variant="outline" onClick={() => setImp(true)} aria-label="匯入行程檔" className="bg-card px-3 sm:px-5"><FileUp />匯入<span className="-ml-2 hidden sm:inline">行程檔</span></Button>
          </div>
        </div>
      </section>
      <div className="mb-4 mt-6 flex flex-wrap items-center justify-between gap-3 sm:mt-9">
        <h2 className="flex items-center gap-3 font-serif text-lg font-bold"><span className="h-4 w-[3px] bg-accent"/>旅程一覽 <span className="num font-sans text-sm font-normal text-mute">{trips.length}</span></h2>
        {(trips.length > 1 || query) && <label className="flex h-10 w-44 items-center gap-2 rounded-md border border-line bg-card px-3 sm:w-64">
          <Search className="size-4 shrink-0 text-mute" /><input type="search" value={query} onChange={e => setQuery(e.target.value)}
            className="w-full bg-transparent text-sm placeholder:text-mute" placeholder="搜尋旅程或地點" aria-label="搜尋旅程或地點" /></label>}
      </div>
      {matches.length ? (
        <ul className={cn('grid gap-5 sm:grid-cols-2', matches.length > 2 && 'lg:grid-cols-3')}>
          {matches.map(t => <TripCard key={t.id} trip={t} featured={matches.length === 1} />)}
        </ul>
      ) : (
        <div className="grid place-items-center gap-3 rounded-xl border border-dashed border-line py-12 text-center">
          <p className="font-serif text-xl">{trips.length ? '找不到符合的旅程' : '還沒有旅程'}</p>
          {trips.length ? <Button variant="outline" onClick={() => setQuery('')}>清除搜尋</Button>
            : <p className="text-mute">新增旅程，或匯入已有的行程檔。</p>}
        </div>
      )}
      <ImportDialog open={imp} onOpenChange={setImp} />
    </div>
  </>
}

function TripCard({ trip, featured }: { trip: Trip; featured: boolean }) {
  const nav = useNavigate()
  const { duplicate, remove, memoryOnly, writeError } = useStore()
  const [del, setDel] = useState(false)
  const [img, setImg] = useState(true)
  const n = rows(trip).filter(r => !r.skipped).length
  const days = Math.max(trip.meta.days, trip.content.days.length)
  const checks = [...trip.content.checklist.filter(c => !trip.hiddenChecks?.includes(c.id)), ...trip.extraChecks]
  const done = checks.filter(c => trip.checks[c.id]).length
  const path = '/trip/' + trip.id
  return (
    <li className={cn('trip-card relative flex flex-col rounded-xl border border-line bg-card', featured && 'col-span-full md:grid md:grid-cols-[43%_1fr]')}>
      <Link to={path} tabIndex={-1} aria-hidden className="journal-map">
        <div className="relative aspect-[3/2] w-full">
          {trip.content.cover && img
            ? <img src={trip.content.cover} alt="" onError={() => setImg(false)} className="h-full w-full object-cover" />
            : <TripMiniMap trip={trip} />}
          <Polaroids trip={trip} />
        </div>
      </Link>
      <div className={cn('flex flex-1 flex-col p-5', featured && 'md:justify-center md:px-9 md:py-7')}>
        <Countdown trip={trip} />
        <h3 className={cn('break-words font-serif text-xl font-bold leading-snug', featured && 'md:pr-10 md:text-[28px]')}><Link to={path} className="hover:text-accent">{trip.meta.name}</Link></h3>
        <p className="num mt-1 text-sm text-mute">{dateRange(trip.meta.startDate, days)}</p>
        <div className="my-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className="inline-flex items-center gap-1.5"><Users className="size-4 text-mute"/>{trip.people} 人</span>
          <span className="inline-flex items-center gap-1.5"><Route className="size-4 text-mute"/>{TRANS[trip.meta.transport]}</span>
          <span className="inline-flex items-center gap-1.5"><MapPin className="size-4 text-mute"/>{n} 站</span>
          <span className="num">每人約 {money(costs(trip).pp, trip.content.currency)}</span>
        </div>
        {!!checks.length && <div className="mb-5 flex items-center gap-3 text-sm text-mute">
          待預約 <progress className="journal-progress flex-1" aria-label="預約進度" value={done} max={checks.length} />{done} / {checks.length}
        </div>}
        <div className={cn('flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-line pt-3', !featured && 'mt-auto')}>
          <Button asChild variant="ghost" className="px-1 text-primary"><Link to={'/read/' + trip.id}><BookOpen />閱讀模式</Link></Button>
          <Button asChild variant="outline" className="bg-card"><Link to={path}>查看行程<ArrowRight /></Link></Button>
        </div>
      </div>
      <div className="absolute right-2 top-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label={`「${trip.meta.name}」選單`} className="bg-bg/90"><MoreHorizontal /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={() => nav('/widget?trip=' + encodeURIComponent(trip.id))}><Smartphone />iPhone 小工具</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => { duplicate(trip.id); toast('已複製一份') }}><Copy />複製一份</DropdownMenuItem>
            <DropdownMenuItem disabled={writeError || memoryOnly} onSelect={() => setDel(true)} className="text-bad"><Trash2 />刪除</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <Confirm open={del} onOpenChange={setDel} title={`刪除「${trip.meta.name}」？`} body="移至本機回收桶，30 天內可從資料管理還原。" confirmLabel="刪除" danger
        onConfirm={() => { remove(trip.id); toast('已從首頁移除') }} />
    </li>
  )
}

function recoveryTrips(): Trip[] {
  try {
    const data = JSON.parse(localStorage.getItem('trip-notes-recovery') ?? '[]')
    return Array.isArray(data) ? data.filter(validTrip) : []
  } catch { return [] }
}

function ImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const add = useStore(s => s.add)
  const nav = useNavigate()
  const go = (t: string) => {
    setErr('')
    try {
      let data
      try { data = JSON.parse(t) } catch { /* AI 回覆可能含 Markdown */ }
      if (data?.format === 'tabilog-library' || data?.app === 'trip-notes') throw Error('請到首頁的「資料管理」選擇「從備份還原」。')
      if (data?.format === 'tabilog-backup') {
        const source: unknown = data.trip
        if (data.version !== 1 || !validTrip(source)) {
          throw new Error('旅程備份格式不完整或版本不支援')
        }
        const now = Date.now()
        const restored = migrate({ ...source, id: uid(), createdAt: now, updatedAt: now,
          meta: { ...source.meta, name: source.meta.name + '（還原）' } })
        add(restored); onOpenChange(false); setText(''); nav('/trip/' + restored.id); toast('已還原為新旅程')
        return
      }
      const trip = tripFromImport(parseTripJson(t))
      add(trip); onOpenChange(false); setText(''); nav(`/trip/${trip.id}`); toast('已匯入')
    } catch (e) { setErr((e as Error).message) }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="匯入行程檔" description="選擇完整備份（還原為副本）、分享 JSON 檔，或直接貼上 AI 回覆的 JSON。">
        {open && recoveryTrips().map(trip => (
          <Button key={trip.id} variant="outline" className="min-w-0 justify-start"
            onClick={() => go(JSON.stringify({ format: 'tabilog-backup', version: 1, trip }))}>
            <span className="truncate">還原上次同步前的副本・{trip.meta.name}</span>
          </Button>
        ))}
        {driveImportAvailable() && (
          <div className="grid gap-1.5">
            <span className="text-sm text-mute">Gemini 匯出到雲端硬碟的文件</span>
            <DriveImportButton onText={t => go(t)} onError={setErr} label="從 Google 雲端硬碟選擇" />
          </div>
        )}
        <div className="grid gap-1.5">
          <Label htmlFor="imp-file">選擇 JSON 檔</Label>
          <input id="imp-file" type="file" accept=".json,application/json,text/plain" className="text-sm file:mr-3 file:h-10 file:rounded-md file:border file:border-line file:bg-bg file:px-3"
            onChange={async e => { const f = e.target.files?.[0]; if (f) go(await f.text()); e.target.value = '' }} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="imp-text">或貼上文字</Label>
          <Textarea id="imp-text" value={text} onChange={e => setText(e.target.value)} className="h-40 font-mono text-xs" placeholder='{"title": "...", ...}' />
        </div>
        {err && <p role="alert" className="text-sm text-bad">{err}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
          <Button onClick={() => go(text)} disabled={!text.trim()}>建立新旅程</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Countdown({ trip }: { trip: Trip }) {
  const start = dayDate(trip.meta.startDate, 0)
  if (!start) return null
  const n = Math.max(trip.meta.days, trip.content.days.length)
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const diff = Math.round((start.getTime() - today.getTime()) / 86400000)
  const label = diff > 0 ? `距出發 ${diff} 天` : diff > -n ? `旅行中・${kanjiNum(1 - diff)}日目` : '旅程已結束'
  return <p className={`mb-1 font-serif text-sm font-bold tracking-wider ${diff > -n ? 'text-accent' : 'text-mute'}`}>{label}</p>
}

/** 卡片左上角：前三個景點／餐廳的拍立得照片 */
function Polaroids({ trip }: { trip: Trip }) {
  if (!hasGoogleKey) return null
  const picks = rows(trip).filter(r => !r.skipped && (r.kind === 'sight' || r.kind === 'meal') && (r.place || r.opt)).slice(0, 3)
  return (
    <div className="pointer-events-none absolute left-3 top-3 z-[2] flex" aria-hidden>
      {picks.map((r, i) => <Polaroid key={r.entry.id} q={r.place?.query || r.opt?.sub || r.opt?.name || r.name} near={r.place} i={i} />)}
    </div>
  )
}
function Polaroid({ q, near, i }: { q: string; near?: Place; i: number }) {
  const { data } = usePhotos(q, near, true)
  const url = data?.photos[0]?.url
  if (!url) return null
  return (
    <span className="polaroid -ml-4 first:ml-0" style={{ transform: `rotate(${[-7, 4, -2][i]}deg) translateY(${[2, -4, 0][i]}px)` }}>
      <img src={url} alt="" className="size-10 object-cover sm:size-11" />
    </span>
  )
}
