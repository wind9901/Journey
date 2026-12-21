import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Copy, FileUp, MoreHorizontal, Plus, Smartphone, Trash2 } from 'lucide-react'
import type { Trip } from '@/lib/types'
import { uid } from '@/lib/utils'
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
import { AppHeader } from '@/components/AppHeader'
import { DriveImportButton, driveImportAvailable } from '@/components/DriveImportButton'
import { toast } from '@/lib/toast'

const TRANS = { car: '自駕', transit: '大眾運輸', both: '自駕／大眾運輸' }

export function TripsPage() {
  const trips = useStore(s => s.trips)
  const sorted = [...trips].sort((a, b) => b.updatedAt - a.updatedAt)
  const [imp, setImp] = useState(false)
  return (
    <>
    <AppHeader title="我的旅程" brand home={false} right={<>
      <Button variant="outline" onClick={() => setImp(true)} aria-label="匯入行程檔" className="px-3 sm:px-4"><FileUp /><span className="hidden sm:inline">匯入行程檔</span></Button>
      <Button asChild className="px-3 sm:px-4"><Link to="/new"><Plus />新增旅程</Link></Button>
    </>} />
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-5 flex justify-end"><Button asChild variant="outline"><Link to="/widget"><Smartphone />Widget 設定</Link></Button></div>
      {sorted.length ? (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {sorted.map(t => <TripCard key={t.id} trip={t} />)}
        </ul>
      ) : (
        <div className="mt-16 grid place-items-center gap-4 text-center">
          <p className="font-serif text-xl">還沒有旅程</p>
          <p className="text-mute">填寫需求，交給 AI 規劃；或匯入之前匯出的行程檔。</p>
          <Button asChild><Link to="/new"><Plus />新增旅程</Link></Button>
        </div>
      )}
      <ImportDialog open={imp} onOpenChange={setImp} />
    </div>
    </>
  )
}

function TripCard({ trip }: { trip: Trip }) {
  const { duplicate, remove } = useStore()
  const [del, setDel] = useState(false)
  const [img, setImg] = useState(true)
  const n = rows(trip).length
  const days = Math.max(trip.meta.days, trip.content.days.length)
  return (
    <li className="trip-card group relative rounded-lg border border-line bg-card transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_28px_-14px_rgba(0,0,0,.35)]">
      <span className="tape tape-l" aria-hidden /><span className="tape tape-r" aria-hidden />
      <Link to={`/trip/${trip.id}`} className="block rounded-lg focus-visible:outline-offset-[-2px]">
        <div className="relative">
          <div className="aspect-[3/2] overflow-hidden rounded-t-lg bg-soft">
            {trip.content.cover && img
              ? <img src={trip.content.cover} alt="" onError={() => setImg(false)} className="h-full w-full object-cover" />
              : <TripMiniMap trip={trip} />}
          </div>
          <Polaroids trip={trip} />
        </div>
        <div className="p-4">
          <Countdown trip={trip} />
          <h2 className="pr-10 font-serif text-lg font-bold leading-snug sm:text-xl">{trip.meta.name}</h2>
          <p className="num mt-1 text-sm text-mute">{dateRange(trip.meta.startDate, days)}</p>
          <p className="num mt-3 text-sm">{[`${trip.people} 人`, TRANS[trip.meta.transport], `${n} 個項目`, `每人約 ${money(costs(trip).pp, trip.content.currency)}`].join('・')}</p>
        </div>
      </Link>
      <div className="absolute right-2 top-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label={`「${trip.meta.name}」選單`} className="bg-bg/90"><MoreHorizontal /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={() => { duplicate(trip.id); toast('已複製一份') }}><Copy />複製一份</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setDel(true)} className="text-bad"><Trash2 />刪除</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <Confirm open={del} onOpenChange={setDel} title={`刪除「${trip.meta.name}」？`} body="刪除後無法復原。建議先在旅程頁匯出 JSON 備份。" confirmLabel="刪除" danger
        onConfirm={() => { remove(trip.id); toast('已刪除') }} />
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
  const label = diff > 0 ? `あと ${diff} 日` : diff > -n ? `旅行中・${kanjiNum(1 - diff)}日目` : 'おかえり'
  return <p className={`mb-1 font-serif text-sm font-bold tracking-wider ${diff > -n ? 'text-accent' : 'text-mute'}`}>{label}</p>
}

/** 卡片右下角：前三個景點／餐廳的拍立得照片 */
function Polaroids({ trip }: { trip: Trip }) {
  if (!hasGoogleKey) return null
  const picks = rows(trip).filter(r => !r.skipped && (r.kind === 'sight' || r.kind === 'meal') && (r.place || r.opt)).slice(0, 3)
  return (
    <div className="pointer-events-none absolute -bottom-8 right-3 z-[2] flex" aria-hidden>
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
      <img src={url} alt="" className="h-12 w-12 object-cover sm:h-14 sm:w-14" />
    </span>
  )
}
