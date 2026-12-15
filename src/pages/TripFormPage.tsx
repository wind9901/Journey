import { openGemini } from '@/lib/gemini'
import { buildPrompt } from '@/lib/prompt'
import { toast } from '@/lib/toast'
import { useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Minus, Plus, Sparkles } from 'lucide-react'
import type { Budget, Pace, Slot, TransportPref, Trip, TripMeta } from '@/lib/types'
import { INTERESTS } from '@/lib/types'
import { dayPrefs, defaultMeta, emptyContent, initDayModes, useStore } from '@/lib/store'
import { dayDate, fmtLong } from '@/lib/derive'
import { Button } from '@/components/ui/button'
import { Input, Label, Textarea } from '@/components/ui/input'
import { uid } from '@/lib/utils'
import { cn } from '@/lib/utils'
import { AppHeader } from '@/components/AppHeader'

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map(([v, l]) => (
        <Button key={v} size="sm" variant={v === value ? 'default' : 'outline'} aria-pressed={v === value} onClick={() => onChange(v)}>{l}</Button>
      ))}
    </div>
  )
}

function Field({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      {htmlFor ? <Label htmlFor={htmlFor}>{label}</Label> : <span className="text-sm text-mute">{label}</span>}
      {children}
      {hint && <p className="text-xs text-mute">{hint}</p>}
    </div>
  )
}

export function TripFormPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const trip = useStore(s => s.trips.find(t => t.id === id))
  const { add, update } = useStore()
  const [m, setM] = useState<TripMeta>(() => trip ? { ...trip.meta } : defaultMeta())
  const [people, setPeople] = useState(trip?.people ?? 2)
  const [err, setErr] = useState('')
  const via = useRef<'gemini' | 'dialog'>('gemini')
  const set = <K extends keyof TripMeta>(k: K, v: TripMeta[K]) => setM(x => ({ ...x, [k]: v }))
  const txt = (k: keyof TripMeta) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(k, e.target.value as never)
  const ret = dayDate(m.startDate, m.days - 1)
  const prefs = dayPrefs(m, m.days)
  const setDayPref = (i: number, v: TransportPref) => setM(x => { const a = dayPrefs(x, x.days); a[i] = v; return { ...x, dayTransport: a } })
  const setAllPref = (v: TransportPref) => setM(x => ({ ...x, transport: v, dayTransport: Array(x.days).fill(v) }))
  const allSame = prefs.every(p => p === prefs[0]) ? prefs[0] : null

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!m.destination.trim()) { setErr('請填目的地'); document.getElementById('f-dest')?.focus(); return }
    const days = Math.max(1, Math.min(30, m.days))
    const dt = dayPrefs(m, days)
    const overall: TransportPref = dt.every(p => p === dt[0]) ? dt[0] : 'both'
    const meta: TripMeta = { ...m, destination: m.destination.trim(), name: m.name.trim() || `${m.destination.trim()} ${days} 日`, days, dayTransport: dt, transport: overall }
    if (trip) {
      update(trip.id, t => {
        t.meta = meta; t.people = people
        while (t.content.days.length < meta.days) t.content.days.push({ title: '', tips: [] })
        if (!t.content.items.length) t.content.days = t.content.days.slice(0, meta.days)
        t.dayModes = initDayModes(meta, t.content.days.length, t.mode, t.dayModes)
      })
      nav(`/trip/${trip.id}`)
    } else {
      const now = Date.now()
      const mode = meta.transport === 'transit' ? 'transit' : 'car'
      const t: Trip = { id: uid(), meta, content: emptyContent(meta.days), mode, dayModes: initDayModes(meta, meta.days, mode), people,
        plan: [], checks: {}, extraChecks: [], dayEdits: {}, createdAt: now, updatedAt: now }
      add(t)
      if (via.current === 'gemini') {
        const r = openGemini(buildPrompt(meta, people), t.id)
        r.copied.then(ok => toast(ok ? '已複製提示詞，Gemini 若沒自動帶入就直接貼上' : '無法自動複製提示詞'))
        nav(`/trip/${t.id}`, r.opened ? undefined : { state: { openAi: true } })
      } else nav(`/trip/${t.id}`, { state: { openAi: true } })
    }
  }

  return (
    <>
    <AppHeader title={trip ? `修改需求・${trip.meta.name}` : '新增旅程'} />
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
      <p className="text-sm text-mute sm:text-base">填好需求後交給 AI 規劃，每個項目都會附上備案。</p>

      <form onSubmit={submit} className="mt-8 grid gap-8" noValidate>
        <fieldset className="grid gap-4">
          <legend className="mb-3 font-serif text-lg sm:text-xl">目的地與日期</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="目的地（必填）" htmlFor="f-dest"><Input id="f-dest" value={m.destination} onChange={txt('destination')} placeholder="例：北海道 道東" aria-invalid={!!err} aria-describedby={err ? 'f-err' : undefined} /></Field>
            <Field label="出發地" htmlFor="f-origin"><Input id="f-origin" value={m.origin} onChange={txt('origin')} /></Field>
          </div>
          <Field label="旅程名稱" htmlFor="f-name"><Input id="f-name" value={m.name} onChange={txt('name')} placeholder="留空會自動命名" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="出發日期" htmlFor="f-date"><Input id="f-date" type="date" value={m.startDate} onChange={txt('startDate')} /></Field>
            <Field label="天數" htmlFor="f-days" hint={ret ? `回程日：${fmtLong(ret)}` : undefined}>
              <Input id="f-days" type="number" min={1} max={30} inputMode="numeric" value={m.days} onChange={e => set('days', Math.max(1, Math.min(30, Math.round(+e.target.value || 1))))} />
            </Field>
          </div>
          <Field label="出發時段"><Seg<Slot> label="出發時段" value={m.slot} onChange={v => set('slot', v)} options={(['早', '中午', '下午', '晚', '不限'] as Slot[]).map(v => [v, v])} /></Field>
          <Field label="人數">
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" aria-label="減少人數" disabled={people <= 1} onClick={() => setPeople(p => Math.max(1, p - 1))}><Minus /></Button>
              <span className="num w-14 text-center text-lg" aria-live="polite">{people} 人</span>
              <Button variant="outline" size="icon" aria-label="增加人數" disabled={people >= 20} onClick={() => setPeople(p => Math.min(20, p + 1))}><Plus /></Button>
            </div>
          </Field>
        </fieldset>

        <fieldset className="grid gap-4">
          <legend className="mb-3 font-serif text-lg sm:text-xl">方式與預算</legend>
          <Field label="交通（全部天數）">
            <Seg<TransportPref> label="全部天數的交通" value={(allSame ?? '') as TransportPref} onChange={setAllPref} options={[['car', '自駕'], ['transit', '大眾運輸'], ['both', '兩種都排']]} />
          </Field>
          <Field label="每天的交通">
            <ul className="divide-y divide-line rounded-lg border border-line">
              {prefs.map((p, i) => {
                const dt = dayDate(m.startDate, i)
                return (
                  <li key={i} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <span className="num text-sm">第 {i + 1} 天{dt && <span className="text-mute">・{dt.getMonth() + 1}/{dt.getDate()}</span>}</span>
                    <Seg<TransportPref> label={`第 ${i + 1} 天交通`} value={p} onChange={v => setDayPref(i, v)} options={[['car', '自駕'], ['transit', '大眾運輸'], ['both', '兩種']]} />
                  </li>
                )
              })}
            </ul>
          </Field>
          <Field label="預算"><Seg<Budget> label="預算" value={m.budget} onChange={v => set('budget', v)} options={(['精省', '中低', '中等', '寬裕'] as Budget[]).map(v => [v, v])} /></Field>
          <Field label="步調"><Seg<Pace> label="步調" value={m.pace} onChange={v => set('pace', v)} options={(['悠閒', '適中', '緊湊'] as Pace[]).map(v => [v, v])} /></Field>
        </fieldset>

        <fieldset className="grid gap-4">
          <legend className="mb-3 font-serif text-lg sm:text-xl">偏好</legend>
          <Field label="住宿偏好" htmlFor="f-lodging"><Input id="f-lodging" value={m.lodging} onChange={txt('lodging')} placeholder="例：溫泉旅館、含早餐" /></Field>
          <Field label="興趣（可多選）">
            <div role="group" aria-label="興趣" className="flex flex-wrap gap-1.5">
              {INTERESTS.map(i => {
                const on = m.interests.includes(i)
                return <Button key={i} size="sm" variant={on ? 'default' : 'outline'} aria-pressed={on} onClick={() => set('interests', on ? m.interests.filter(x => x !== i) : [...m.interests, i])}>{i}</Button>
              })}
            </div>
          </Field>
          <Field label="飲食限制" htmlFor="f-diet"><Input id="f-diet" value={m.diet} onChange={txt('diet')} placeholder="例：不吃生食" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="必去" htmlFor="f-must"><Input id="f-must" value={m.mustGo} onChange={txt('mustGo')} /></Field>
            <Field label="想避開" htmlFor="f-avoid"><Input id="f-avoid" value={m.avoid} onChange={txt('avoid')} /></Field>
          </div>
          <Field label="其他需求" htmlFor="f-other"><Textarea id="f-other" value={m.other} onChange={txt('other')} placeholder="例：小孩小學二年級" /></Field>
        </fieldset>

        {err && <p id="f-err" role="alert" className="text-sm text-bad">{err}</p>}
        <div className={cn('flex flex-wrap justify-end gap-2 border-t border-line pt-6')}>
          <Button variant="outline" onClick={() => nav(trip ? `/trip/${trip.id}` : '/')}>取消</Button>
          {trip ? <Button type="submit" size="lg">儲存需求</Button> : <>
            <Button type="submit" variant="outline" size="lg" onClick={() => { via.current = 'dialog' }}>其他 AI</Button>
            <Button type="submit" size="lg" onClick={() => { via.current = 'gemini' }}><Sparkles />建立並用 Gemini 規劃</Button>
          </>}
        </div>
      </form>
    </div>
    </>
  )
}
