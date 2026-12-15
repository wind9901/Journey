/* 每天開頭的封面：當天第一個景點／餐廳的照片淡淡鋪底，大字日期與「一日目」 */
import type { Trip } from '@/lib/types'
import { dayDate, fmtShort, fmtWeek, rows } from '@/lib/derive'
import { hasGoogleKey, usePhotos } from '@/lib/gmaps'
import { cn } from '@/lib/utils'

const KAN = '〇一二三四五六七八九'
export function kanjiNum(n: number) {
  if (n <= 10) return n === 10 ? '十' : KAN[n]
  if (n < 20) return '十' + KAN[n - 10]
  return KAN[Math.floor(n / 10)] + '十' + (n % 10 ? KAN[n % 10] : '')
}

export function DayCover({ trip, day, weather, className }: { trip: Trip; day: number; weather?: string; className?: string }) {
  const first = rows(trip).find(r => r.day === day && !r.skipped && (r.kind === 'sight' || r.kind === 'meal') && (r.place || r.opt))
  const q = first ? (first.place?.query || first.opt?.sub || first.opt?.name || first.name) : ''
  const { data } = usePhotos(q, first?.place, hasGoogleKey && !!first)
  const photo = data?.photos[0]?.url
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
