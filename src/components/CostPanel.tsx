import { Minus, Plus } from 'lucide-react'
import type { Trip } from '@/lib/types'
import { KIND_LABEL, KIND_ORDER } from '@/lib/types'
import { costs, money } from '@/lib/derive'
const COL = { transport: 'bg-c1', hotel: 'bg-c2', meal: 'bg-c3', sight: 'bg-c4' } as const

export function CostPanel({ trip, update }: { trip: Trip; update: (fn: (t: Trip) => void) => void }) {
  const { by, pp, total } = costs(trip), cur = trip.content.currency
  return (
    <section aria-labelledby="cost-h">
      <h2 id="cost-h" className="text-sm text-mute">每人預估花費</h2>
      <div className="flex items-end justify-between gap-3">
        <p className="num font-serif text-[32px] leading-tight sm:text-[40px]">{money(pp, cur)}</p>
        <div className="flex items-center gap-1 pb-1">
          <button type="button" aria-label="減少人數" disabled={trip.people <= 1} onClick={() => update(t => { t.people = Math.max(1, t.people - 1) })}
            className="grid h-8 w-8 place-items-center rounded-md border border-line disabled:opacity-40"><Minus className="size-3.5" /></button>
          <span className="num w-10 text-center text-sm" aria-live="polite">{trip.people} 人</span>
          <button type="button" aria-label="增加人數" disabled={trip.people >= 20} onClick={() => update(t => { t.people = Math.min(20, t.people + 1) })}
            className="grid h-8 w-8 place-items-center rounded-md border border-line disabled:opacity-40"><Plus className="size-3.5" /></button>
        </div>
      </div>
      <p className="num text-xs text-mute sm:text-sm">全團 {money(total, cur)}</p>
      <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-soft" role="img" aria-label="花費比例">
        {KIND_ORDER.map(k => by[k] > 0 && <span key={k} className={COL[k]} style={{ width: `${(by[k] / Math.max(pp, 1)) * 100}%` }} />)}
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-5 text-xs sm:text-sm">
        {KIND_ORDER.map(k => (
          <div key={k} className="flex items-center justify-between gap-2 border-b border-line py-1.5">
            <dt className="flex items-center gap-1.5 whitespace-nowrap"><span className={`size-2 rounded-full ${COL[k]}`} aria-hidden />{KIND_LABEL[k]}</dt>
            <dd className="num whitespace-nowrap">{money(by[k], cur)}<span className="ml-1.5 text-mute">{pp ? Math.round((by[k] / pp) * 100) : 0}%</span></dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
