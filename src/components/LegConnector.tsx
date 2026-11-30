import { Car, Footprints, TrainFront } from 'lucide-react'
import type { Leg } from '@/lib/routes'
import { durText } from '@/lib/routes'
const LABEL = { walk: '步行', car: '開車', transit: '大眾運輸' } as const

/** 兩個停留點之間的移動時間 */
export function LegConnector({ leg, late }: { leg: Leg; late?: boolean }) {
  const I = leg.travel === 'walk' ? Footprints : leg.travel === 'car' ? Car : TrainFront
  const mode = leg.travel === 'walk' ? 'walking' : leg.travel === 'car' ? 'driving' : 'transit'
  const href = `https://www.google.com/maps/dir/?api=1&origin=${leg.a.lat},${leg.a.lon}&destination=${leg.b.lat},${leg.b.lon}&travelmode=${mode}`
  return (
    <div className="grid grid-cols-[46px_minmax(0,1fr)] gap-x-2.5 py-1 sm:grid-cols-[64px_minmax(0,1fr)] sm:gap-x-4" aria-label={`移動：${LABEL[leg.travel]}約 ${durText(leg.min)}`}>
      <span className="flex justify-start"><span className="move-arrow ml-[13px] !h-[18px] sm:ml-[16px]" aria-hidden /></span>
      <a href={href} target="_blank" rel="noopener noreferrer"
        className={`inline-flex w-fit items-center gap-1.5 rounded-full border border-dashed px-2.5 py-0.5 text-xs hover:bg-soft ${late ? 'border-bad text-bad' : 'border-line text-mute'}`}>
        <I className="size-3.5" aria-hidden />
        {LABEL[leg.travel]} {leg.google ? '' : '約 '}<span className="num">{durText(leg.min)}</span>
        <span className="num">・{leg.km} km</span>
        <span className="sr-only">（Google 地圖路線，開新分頁）</span>
      </a>
    </div>
  )
}
