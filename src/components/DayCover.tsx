/* 每天開頭的封面：當天景點中 Google 評論數最多（最受歡迎）那個地點的照片淡淡鋪底，大字日期與「一日目」 */
import { useEffect, useMemo, useState } from 'react'
import type { Trip } from '@/lib/types'
import { dayDate, fmtShort, fmtWeek, rows } from '@/lib/derive'
import { fetchPhotos, hasGoogleKey } from '@/lib/gmaps'

/** 當天所有景點（沒有景點時用餐廳）裡，Google 評論數最多的那張照片 */
export function useDayCoverPhoto(trip: Trip, day: number) {
  const cands = useMemo(() => {
    const list = rows(trip).filter(r => r.day === day && !r.skipped && (r.place || r.opt))
    const sights = list.filter(r => r.kind === 'sight')
    return (sights.length ? sights : list.filter(r => r.kind === 'meal')).slice(0, 8)
      .map(r => ({ q: r.place?.query || r.opt?.sub || r.opt?.name || r.name, near: r.place }))
  }, [trip, day])
  const sig = cands.map(c => c.q).join('|')
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!hasGoogleKey || !cands.length) { setUrl(undefined); return }
    let alive = true
    Promise.all(cands.map(c => fetchPhotos(c.q, c.near))).then(res => {
      if (!alive) return
      const best = res.filter(r => r?.photos[0]).sort((a, b) => (b!.ratingCount ?? 0) - (a!.ratingCount ?? 0))[0]
      setUrl(best?.photos[0].url)
    })
    return () => { alive = false }
  }, [sig]) // eslint-disable-line
  return url
}
import { cn } from '@/lib/utils'

const KAN = '〇一二三四五六七八九'
export function kanjiNum(n: number) {
  if (n <= 10) return n === 10 ? '十' : KAN[n]
  if (n < 20) return '十' + KAN[n - 10]
  return KAN[Math.floor(n / 10)] + '十' + (n % 10 ? KAN[n % 10] : '')
}

export function DayCover({ trip, day, weather, className }: { trip: Trip; day: number; weather?: string; className?: string }) {
  const photo = useDayCoverPhoto(trip, day)
  const dt = dayDate(trip.meta.startDate, day)
  const today = dt && new Date().toDateString() === dt.toDateString()
  return (
    <div className={cn('day-cover relative overflow-hidden rounded-xl', photo ? 'min-h-[150px] sm:min-h-[190px]' : 'min-h-[96px]', className)}>
      {photo && <img src={photo} alt="" aria-hidden className="cover-img absolute inset-0 h-full w-full object-cover" />}
      <div className="relative flex h-full flex-col justify-end gap-1 p-4 sm:p-5" style={{ minHeight: 'inherit' }}>
        <p className="flex items-center gap-2">
          <span className="font-serif text-sm font-bold tracking-[0.2em] text-accent">{kanjiNum(day + 1)}日目</span>
          {today && <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-white">今天</span>}
        </p>
        <p className="flex flex-wrap items-baseline gap-x-3">
          <span className="num font-serif text-[40px] font-bold leading-none sm:text-[52px]">{fmtShort(dt) || `Day ${day + 1}`}</span>
          <span className="font-serif text-base text-mute sm:text-lg">{fmtWeek(dt)}</span>
          {weather && <span className="text-sm text-mute">{weather}</span>}
        </p>
      </div>
    </div>
  )
}
