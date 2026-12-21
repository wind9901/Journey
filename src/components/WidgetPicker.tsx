import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronRight, Copy, ExternalLink, MapPin, Smartphone, TrainFront } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Trip } from '@/lib/types'
import { copyText } from '@/lib/platform'
import { phoneSource } from '@/lib/widget'
import { nextStop, phonePacket, phoneTrip } from '@/lib/widgetTrips'
import { cn } from '@/lib/utils'
import { Button } from './ui/button'
import { Dialog, DialogContent } from './ui/dialog'

const appStore = 'https://apps.apple.com/app/scriptable/id1405459188'
const scriptable = 'scriptable:///run?scriptName=' + encodeURIComponent('たびログ') + '&action=import'

export function WidgetPicker({ trips, selected, select }: {
  trips: Trip[]; selected: string; select: (id: string) => void
}) {
  const selectedButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    selectedButton.current?.scrollIntoView({ block: 'nearest' })
  }, [selected])
  const [all, setAll] = useState(false)
  const [install, setInstall] = useState(false)
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const [sent, setSent] = useState('')
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])
  const options = useMemo(() => trips.map(t => {
    const data = phoneTrip(t)
    return { trip: t, data, available: !!data.start && !!data.stops.length }
  }).sort((a, b) => b.data.updated - a.data.updated), [trips])
  const chosen = options.find(o => o.data.id === selected)
  const eligible = options.filter(o => o.available).map(o => o.trip)
  const next = chosen && nextStop(chosen.data, now)
  const extra = all && eligible.length > 1
  async function transfer() {
    if (!chosen) return
    setError('')
    try {
      const packet = phonePacket(chosen.trip, extra ? eligible : [])
      if (!await copyText(packet)) throw Error('無法複製，請允許使用剪貼簿後再試。')
      setSent(extra ? eligible.length + ' 趟旅程' : '「' + chosen.data.name + '」')
    } catch (e) { setError((e as Error).message) }
  }

  return <>
    <div className="grid items-start gap-6 md:grid-cols-[1fr_1.12fr] md:gap-9">
      <div className="grid gap-4">
        <div className="widget-stage">
          <div className="widget-sample">
            <div className="flex items-center justify-between gap-3 text-sm font-semibold">
              <span className="truncate">{chosen?.data.name || 'たびログ'}</span>
              {chosen && <button type="button" className="shrink-0 text-xs text-accent" onClick={() => selectedButton.current?.focus()}>切換 ›</button>}
            </div>
            {next ? <>
              <p className="num mt-3 font-serif text-2xl font-bold text-accent">{next.date.getMonth()+1}/{next.date.getDate()}　{next.date.toTimeString().slice(0, 5)}</p>
              <p className="mt-1 truncate text-base font-semibold">{next.title}</p>
              {next.place && <p className="mt-1 flex items-center gap-1 text-xs text-mute"><MapPin className="size-3 shrink-0"/><span className="truncate">{next.place}</span></p>}
            </> : <p className="my-7 font-serif text-lg text-mute">{!chosen ? '請選擇旅程' : !chosen.available ? '請先設定日期並加入行程' : '沒有後續行程'}</p>}
          </div>
          <span className="mt-4 flex items-center justify-center gap-1.5 text-xs text-mute"><Smartphone className="size-3.5" />主畫面預覽</span>
        </div>
        <button onClick={() => { setInstall(true); setCopied(false); setCopyFailed(false) }} className="flex min-h-11 items-center gap-3 rounded-lg border border-line bg-card px-4 py-3 text-left hover:border-primary">
          <TrainFront className="size-5 shrink-0 text-accent"/>
          <span className="flex-1 text-sm font-medium">首次安裝或更新腳本<span className="mt-0.5 block text-xs font-normal text-mute">只需 Scriptable，免 Google 設定</span></span>
          <ChevronRight className="size-4"/>
        </button>
      </div>
      <section className="grid gap-4">
        <h2 className="font-serif text-xl font-bold">選擇要顯示的旅程</h2>
        {!trips.length ? <Button asChild><Link to="/new">新增旅程</Link></Button> : <>
          <div className="max-h-72 divide-y divide-line overflow-auto rounded-xl border border-line bg-card">
            {options.map(({ data, available }) => {
              const active = data.id === selected
              return <button key={data.id} ref={active ? selectedButton : undefined} type="button" aria-pressed={active} onClick={() => { select(data.id); setError('') }}
                className={cn('flex w-full items-center gap-3 px-4 py-3 text-left focus-visible:outline-offset-[-3px]', active ? 'bg-[var(--accent-soft)]' : 'hover:bg-soft')}>
                <span className="flex-1">
                  <span className="block truncate font-medium">{data.name}</span>
                  <span className="num mt-0.5 block text-xs text-mute">{data.start || '未定日期'} · {data.stops.length} 站{!available && ' · 尚未完成'}</span>
                </span>
                <span className={cn('grid size-5 shrink-0 place-items-center rounded-full border', active ? 'border-accent bg-accent text-card' : 'border-mute')}>
                  {active && <Check className="size-3.5" strokeWidth={3}/>}
                </span>
              </button>
            })}
          </div>
          {eligible.length > 1 && <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} className="size-4 accent-[var(--accent)]" />
            一起複製全部可用旅程（{eligible.length} 趟）
          </label>}
          <Button disabled={!chosen?.available} onClick={transfer}><Copy />{extra ? '複製 ' + eligible.length + ' 趟旅程' : '複製旅程到 iPhone'}</Button>
          <p className="text-sm leading-relaxed text-mute">點小工具標題即可切換手機裡的旅程。副本不含費用和備註，行程變更後請重新複製。</p>
          {error && <p className="text-sm text-bad" role="alert">{error}</p>}
        </>}
      </section>
    </div>

    <Dialog open={install} onOpenChange={setInstall}>
      <DialogContent title="在 iPhone 安裝小工具" description="先在手機完成一次設定。已安裝舊版的話，替換原腳本即可，雲端設定會保留。">
        <p className="text-sm">1. 安裝 <a href={appStore} target="_blank" rel="noreferrer" className="font-medium text-primary underline">Scriptable</a>。按右上角「＋」新增腳本，命名為 <b>たびログ</b>。</p>
        <Button onClick={async () => {
          const ok = await copyText(phoneSource)
          setCopied(ok); setCopyFailed(!ok)
        }}><Copy />{copied ? '已複製程式碼' : '複製 iPhone 程式碼'}</Button>
        {copyFailed && <p role="alert" className="text-sm text-bad">請允許使用剪貼簿，再試一次。</p>}
        <p className="text-sm">2. 貼到 Scriptable 並儲存。回到這裡選旅程，按「複製旅程到 iPhone」，再執行腳本並選「從 Journey 貼上旅程」。</p>
        <p className="text-sm">3. 長按主畫面，加入 Scriptable 中型小工具。長按小工具選「編輯小工具」，指定 <b>たびログ</b>。參數留空。</p>
        <Button variant="outline" onClick={() => setInstall(false)}>回到旅程選擇</Button>
      </DialogContent>
    </Dialog>
    <Dialog open={!!sent} onOpenChange={open => { if (!open) setSent('') }}>
      <DialogContent title="已複製到剪貼簿" description={sent + ' 還需要在 Scriptable 中確認加入。'}>
        <p className="text-sm">按下方按鈕，允許貼上後確認旅程名稱，再按「加入並顯示」。</p>
        <Button asChild><a href={scriptable}><ExternalLink />開啟 Scriptable</a></Button>
        <p className="text-xs leading-relaxed text-mute">若無法開啟，請在 iPhone 手動執行「たびログ」，選「從 Journey 貼上旅程」。主畫面更新時間由 iOS 決定。</p>
        <Button variant="outline" onClick={() => { setSent(''); setInstall(true); setCopied(false); setCopyFailed(false) }}>還沒安裝或找不到貼上選項</Button>
      </DialogContent>
    </Dialog>
  </>
}
