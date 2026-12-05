/* 沈浸式閱讀模式：只留行程本身，大字、留白、一天一章，往下捲就讀完整趟旅程。 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ALargeSmall, MapPin, X } from 'lucide-react'
import type { Trip } from '@/lib/types'
import { MODE_LABEL } from '@/lib/types'
import { useStore } from '@/lib/store'
import { dateRange, dayCount, dayDate, fmtShort, fmtWeek, gDir, gSearch, gSearchName, modeOf, money, rows, type Row } from '@/lib/derive'
import { durText, toMin, useDayEstimates, type Leg, type RowEst } from '@/lib/routes'
import { hasGoogleKey, usePhotos } from '@/lib/gmaps'
import { useWeather, weatherLabel } from '@/lib/weather'
import { cn } from '@/lib/utils'

const SIZES = [17, 19, 22]
const KIND = { transport: '交通', hotel: '住宿', meal: '用餐', sight: '景點' } as const
const TRAVEL = { walk: '步行', car: '開車', transit: '大眾運輸' } as const

export function ReadPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const trip = useStore(s => s.trips.find(t => t.id === id))
  const [size, setSize] = useState(() => { try { return Math.min(2, Math.max(0, +(localStorage.getItem('tabilog-read-size') ?? 1))) } catch { return 1 } })
  const [bar, setBar] = useState(true)
  const [cur, setCur] = useState(0)
  const last = useRef(0)

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY
      setBar(y < 80 || y < last.current)
      last.current = y
      const heads = Array.from(document.querySelectorAll<HTMLElement>('[data-chapter]'))
      let c = 0
      heads.forEach((h, i) => { if (h.getBoundingClientRect().top < window.innerHeight * 0.35) c = i })
      setCur(c)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') nav(-1) }
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('keydown', onKey)
    return () => { removeEventListener('scroll', onScroll); removeEventListener('keydown', onKey) }
  }, [nav])

  // 旅行當天：自動捲到「下一個」行程
  useEffect(() => {
    const t = setTimeout(() => document.querySelector('[data-now]')?.scrollIntoView({ block: 'center' }), 400)
    return () => clearTimeout(t)
  }, [])

  if (!trip) return <p className="p-10 text-center text-mute">找不到這個旅程</p>
  const n = dayCount(trip)
  const changeSize = () => { const v = (size + 1) % 3; setSize(v); try { localStorage.setItem('tabilog-read-size', String(v)) } catch { /* ignore */ } }

  return (
    <div className="reader min-h-screen" style={{ ['--rs' as string]: `${SIZES[size]}px` }}>
      <div className={cn('reader-bar fixed inset-x-0 top-0 z-40 transition-transform duration-300', !bar && '-translate-y-full')}>
        <div className="reader-wrap mx-auto flex max-w-[720px] items-center gap-2 px-4 py-2">
          <button type="button" onClick={() => nav(-1)} aria-label="離開閱讀模式" className="grid h-10 w-10 place-items-center rounded-full hover:bg-soft"><X className="size-5" /></button>
          <nav aria-label="跳到日期" className="no-scrollbar flex flex-1 justify-center gap-1 overflow-x-auto">
            {Array.from({ length: n }, (_, i) => (
              <button key={i} type="button" onClick={() => document.getElementById(`ch-${i}`)?.scrollIntoView({ behavior: 'smooth' })}
                aria-current={cur === i} className={cn('num h-9 shrink-0 rounded-full px-3 text-sm', cur === i ? 'bg-ink text-bg' : 'text-mute hover:bg-soft')}>
                {fmtShort(dayDate(trip.meta.startDate, i)) || `Day ${i + 1}`}
              </button>
            ))}
          </nav>
          <button type="button" onClick={changeSize} aria-label={`字級：${['小', '中', '大'][size]}，按一下切換`} className="grid h-10 w-10 place-items-center rounded-full hover:bg-soft"><ALargeSmall className="size-5" /></button>
        </div>
      </div>

      <div className="reader-wrap mx-auto max-w-[680px] px-6 pb-32 pt-24 sm:px-10">
        <header className="mb-16 text-center">
          <p className="text-[11px] tracking-[0.35em] text-mute">TABI LOG</p>
          <h1 className="mt-4 font-serif text-[2.2em] font-semibold leading-tight [text-wrap:balance]">{trip.meta.name}</h1>
          <p className="num mt-3 text-mute">{dateRange(trip.meta.startDate, n)}</p>
          <p className="mt-1 text-mute">{trip.meta.origin && `${trip.meta.origin}出發・`}{trip.people} 人</p>
        </header>
        {Array.from({ length: n }, (_, d) => <Chapter key={d} trip={trip} day={d} />)}
        <p className="mt-24 text-center font-serif text-mute">— 旅程結束 —</p>
      </div>
    </div>
  )
}

function Chapter({ trip, day }: { trip: Trip; day: number }) {
  const { est, legs } = useDayEstimates(trip, day)
  const wx = useWeather(trip)
  const list = useMemo(() => rows(trip).filter(r => r.day === day && !r.skipped), [trip, day])
  const dt = dayDate(trip.meta.startDate, day)
  const info = trip.content.days[day] ?? { title: '', tips: [] }
  const ed = trip.dayEdits[day] ?? {}
  const w = wx.status !== 'off' ? wx.days[day] : undefined
  const night = ed.night ?? info.night

  // 今天的下一個行程
  const nowKey = useMemo(() => {
    if (!dt) return null
    const today = new Date(); if (today.toDateString() !== dt.toDateString()) return null
    const m = today.getHours() * 60 + today.getMinutes()
    return list.find(r => toMin(est[r.entry.id]?.estStart ?? r.time) >= m - 30)?.entry.id ?? null
  }, [dt, list, est])

  return (
    <section id={`ch-${day}`} data-chapter className="mb-24 scroll-mt-16">
      <header className="mb-10 border-b border-line pb-6">
        <p className="text-[11px] tracking-[0.3em] text-mute">DAY {day + 1}</p>
        <h2 className="mt-2 font-serif text-[1.9em] leading-tight">
          <span className="num">{fmtShort(dt)}</span><span className="ml-3 text-[0.55em] text-mute">{fmtWeek(dt)}</span>
        </h2>
        {(ed.title ?? info.title) && <p className="mt-1 font-serif text-[1.25em]">{ed.title ?? info.title}</p>}
        <p className="mt-3 text-[0.8em] text-mute">
          {[MODE_LABEL[modeOf(trip, day)], w && `${weatherLabel(w.code)} ${w.tmax}°／${w.tmin}°`, info.sunrise && `日出 ${w?.sunrise ?? info.sunrise}`, info.sunset && `日落 ${w?.sunset ?? info.sunset}`, night && `住 ${night}`].filter(Boolean).join('　·　')}
        </p>
        {!!info.tips.length && <ul className="mt-3 space-y-1 text-[0.85em] italic text-mute">{info.tips.map((t, i) => <li key={i}>— {t}</li>)}</ul>}
      </header>
      <ol className="relative">
        {list.map(r => (
          <li key={r.entry.id}>
            {legs[r.entry.id] && <LegLine leg={legs[r.entry.id]} />}
            <Stop r={r} trip={trip} est={est[r.entry.id]} now={nowKey === r.entry.id} />
          </li>
        ))}
        {!list.length && <p className="text-mute">這天沒有安排</p>}
      </ol>
    </section>
  )
}

function LegLine({ leg }: { leg: Leg }) {
  return (
    <p className="my-1 ml-[5.4em] flex items-center gap-2 text-[0.75em] text-mute">
      <span className="h-6 border-l border-dashed border-mute" aria-hidden />
      {TRAVEL[leg.travel]} {leg.google ? '' : '約 '}{durText(leg.min)}・{leg.km} km
    </p>
  )
}

function Stop({ r, trip, est, now }: { r: Row; trip: Trip; est?: RowEst; now: boolean }) {
  const o = r.opt
  const start = est?.estStart ?? r.time
  const end = r.kind === 'transport' ? (r.entry.fixed?.arr ?? est?.estArrive ?? o?.arrive) : est?.estEnd
  const q = r.place?.query || o?.sub || o?.name || r.name
  const { data: ph } = usePhotos(q, r.place, hasGoogleKey && r.kind !== 'transport')
  const photo = ph?.photos[0]?.url
  const from = r.item?.from ? trip.content.places[r.item.from] : undefined
  const to = r.item?.to ? trip.content.places[r.item.to] : undefined
  const mapHref = r.kind === 'transport' && from && to ? gDir([from, to], r.mode) : ph?.mapsUrl || (r.place ? gSearch(r.place) : gSearchName(q))
  const mapLabel = r.kind === 'transport' ? '在 Google 地圖看路線' : '在 Google 地圖開啟'
  return (
    <article {...(now ? { 'data-now': '' } : {})} className={cn('reader-stop py-5', now && 'reader-now')}>
      <div className="num pt-[0.15em] font-serif leading-tight">
        <span className={cn('block text-[1.05em]', est?.estStart && 'text-warn')}>{start}</span>
        {end && <span className="mt-1 block text-[0.7em] text-mute">{r.kind === 'transport' ? '↓ ' : '～'}{end}</span>}
      </div>
      <div className="reader-text">
        <p className="text-[0.7em] tracking-[0.15em] text-mute">
          {KIND[r.kind]}{r.entry.confirmed && <span className="ml-2 tracking-normal text-ok">✓ 已確定</span>}{now && <span className="ml-2 tracking-normal text-primary">● 接下來</span>}
        </p>
        <h3 className="mt-0.5 font-serif text-[1.3em] font-semibold leading-snug">{r.title}</h3>
        {r.name !== r.title && <p className="mt-0.5 text-[0.95em]">{r.name}</p>}
        {(o?.summary || r.entry.custom?.detail) && <p className="mt-2 leading-[1.85] text-ink">{o?.summary || r.entry.custom?.detail}</p>}
        <p className="mt-2 text-[0.78em] text-mute">
          {[r.entry.fixed?.label, o?.duration, o?.hours && `營業 ${o.hours}`, ph?.rating != null && `Google ★${ph.rating.toFixed(1)}`, r.costPP ? `每人 ${money(r.costPP, trip.content.currency)}` : ''].filter(Boolean).join('　·　')}
        </p>
        {o?.status && o.status.tone !== 'ok' && <p className={cn('mt-1 text-[0.8em]', o.status.tone === 'bad' ? 'text-bad' : 'text-warn')}>※ {o.status.label}</p>}
        {est?.alert && <p className="mt-1 text-[0.8em] text-bad">※ {est.alert}</p>}
        {r.entry.note && <blockquote className="mt-3 border-l-2 border-line pl-3 text-[0.9em] italic text-mute">{r.entry.note}</blockquote>}
      </div>
      <div className="reader-media">
        {photo && <img src={photo} alt={r.name} loading="lazy" className="fade-edges aspect-[16/10] w-full rounded object-cover" />}
        {ph?.photos[0]?.by && <p className="mt-1 truncate text-right text-[0.6em] text-mute">照片：{ph.photos[0].by}・Google</p>}
        <a href={mapHref} target="_blank" rel="noopener noreferrer"
          className="mt-2 inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-line px-3.5 text-[0.75em] text-primary hover:bg-soft">
          <MapPin className="size-4" aria-hidden />{mapLabel}<span className="sr-only">（開新分頁）</span>
        </a>
      </div>
    </article>
  )
}
