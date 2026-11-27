import { useState } from 'react'
import { ChevronDown, Plus, X } from 'lucide-react'
import type { Trip } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { uid } from '@/lib/utils'

export function Checklist({ trip, update }: { trip: Trip; update: (fn: (t: Trip) => void) => void }) {
  const [txt, setTxt] = useState('')
  const hidden = new Set(trip.hiddenChecks ?? [])
  const list = [...trip.content.checklist.filter(c => !hidden.has(c.id)).map(c => ({ ...c, custom: false })), ...trip.extraChecks.map(c => ({ ...c, due: undefined, custom: true }))]
  const done = list.filter(c => trip.checks[c.id]).length
  const add = () => { const v = txt.trim(); if (!v) return; update(t => { t.extraChecks.push({ id: uid(), label: v.slice(0, 160) }) }); setTxt('') }
  return (
    <details className="group" open={typeof window !== 'undefined' && window.innerWidth >= 1024}>
      <summary className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2">
        <h2 className="font-serif text-base sm:text-lg">待預約</h2>
        <span className="num flex items-center gap-1 text-sm text-mute">{done}/{list.length}<ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden /></span>
      </summary>
      <ul className="mt-2 divide-y divide-line">
        {list.map(c => (
          <li key={c.id} className="flex items-center gap-3 py-2">
            <input id={'c-' + c.id} type="checkbox" className="size-5 shrink-0 accent-[var(--primary)]" checked={!!trip.checks[c.id]}
              onChange={e => update(t => { t.checks[c.id] = e.target.checked })} />
            <label htmlFor={'c-' + c.id} className={`flex-1 text-sm ${trip.checks[c.id] ? 'text-mute line-through' : ''}`}>
              {c.label}{c.due && <span className="ml-2 text-xs text-mute">・{c.due}</span>}
            </label>
            <Button variant="ghost" size="icon" className="h-9 w-9 text-mute" aria-label={`刪除待辦：${c.label}`} onClick={() => update(t => {
              if (c.custom) t.extraChecks = t.extraChecks.filter(x => x.id !== c.id)
              else t.hiddenChecks = [...(t.hiddenChecks ?? []), c.id]
              delete t.checks[c.id]
            })}><X /></Button>
          </li>
        ))}
        {!list.length && <li className="py-3 text-sm text-mute">目前沒有待預約項目</li>}
      </ul>
      <form className="mt-2 flex gap-2" onSubmit={e => { e.preventDefault(); add() }}>
        <label htmlFor="newchk" className="sr-only">新增待辦</label>
        <Input id="newchk" value={txt} onChange={e => setTxt(e.target.value)} placeholder="自訂待辦，例如：買滑雪手套" />
        <Button type="submit" variant="outline" size="icon" aria-label="新增待辦"><Plus /></Button>
      </form>
    </details>
  )
}
