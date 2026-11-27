import { create } from 'zustand'
import type { Mode, Trip, TripContent, TripMeta } from './types'
import { buildPlan } from './derive'
import { parseTripJson, type ParsedImport } from './parse'
import { SAMPLE } from './sample'
import { deepClone, uid } from './utils'

const KEY = 'trip-notes'

export const emptyContent = (days: number, currency = 'JPY'): TripContent => ({
  days: Array.from({ length: days }, () => ({ title: '', tips: [] })), places: {}, items: [], checklist: [], currency,
})

export function defaultMeta(): TripMeta {
  const d = new Date(); d.setDate(d.getDate() + 30)
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return { destination: '', origin: '札幌', name: '', startDate: iso, slot: '不限', days: 3, transport: 'car', budget: '中等', pace: '適中',
    lodging: '', interests: [], diet: '', mustGo: '', avoid: '', other: '' }
}

function fixMeta(m: Partial<TripMeta> | undefined, fallbackName: string, days: number): TripMeta {
  const b = defaultMeta()
  const mm = { ...b, ...(m ?? {}) } as TripMeta
  mm.name = String(mm.name || fallbackName || mm.destination || '未命名旅程').slice(0, 60)
  mm.days = Math.max(1, Math.min(30, Math.round(+mm.days || days)))
  if (!Array.isArray(mm.interests)) mm.interests = []
  if (!['car', 'transit', 'both'].includes(mm.transport)) mm.transport = 'car'
  return mm
}

export function tripFromImport(p: ParsedImport): Trip {
  const days = p.content.days.length
  const meta = fixMeta(p.meta, p.title, days)
  meta.days = Math.max(meta.days, days)
  const hasModes = p.content.items.some(i => i.modes || i.options.some(o => o.mode))
  if (!p.meta && hasModes) meta.transport = 'both'
  const mode: Mode = p.mode ?? (meta.transport === 'transit' ? 'transit' : 'car')
  const now = Date.now()
  const dayModes = initDayModes(meta, p.content.days.length, mode, p.dayModes)
  return { id: uid(), meta, content: p.content, mode, dayModes, people: p.people ?? 2, plan: buildPlan(p.content), checks: {}, extraChecks: [], dayEdits: {}, createdAt: now, updatedAt: now }
}

export function dayPrefs(m: TripMeta, n: number): ('car' | 'transit' | 'both')[] {
  return Array.from({ length: n }, (_, i) => m.dayTransport?.[i] ?? m.transport)
}
export function initDayModes(m: TripMeta, n: number, fallback: Mode, given?: Mode[]): Mode[] {
  return dayPrefs(m, Math.max(n, m.days)).map((p, i) => (p === 'both' ? given?.[i] ?? fallback : p))
}

export function migrate(t: Trip): Trip {
  if (!Array.isArray(t.dayModes)) t.dayModes = initDayModes(t.meta, t.content.days.length, t.mode)
  return t
}

function sampleTrip(): Trip { const t = tripFromImport(parseTripJson(JSON.stringify(SAMPLE))); t.id = 'sample-doto'; t.createdAt = t.updatedAt = 1; return t }

export function validTrip(t: unknown): t is Trip {
  const x = t as Trip
  return !!x && typeof x.id === 'string' && !!x.meta && typeof x.meta.name === 'string' && !!x.content && Array.isArray(x.content.items)
    && Array.isArray(x.content.days) && typeof x.content.places === 'object' && Array.isArray(x.plan) && (x.mode === 'car' || x.mode === 'transit')
    && typeof x.people === 'number' && typeof x.checks === 'object' && Array.isArray(x.extraChecks) && typeof x.dayEdits === 'object'
}

interface Loaded { trips: Trip[]; deleted: Record<string, number>; memoryOnly: boolean; warning: string | null }
function load(): Loaded {
  let raw: string | null = null
  try { raw = localStorage.getItem(KEY) } catch { return { trips: [sampleTrip()], deleted: {}, memoryOnly: true, warning: '這個瀏覽器無法使用本機儲存，資料只在這次開啟期間有效。' } }
  if (raw == null) return { trips: [sampleTrip()], deleted: {}, memoryOnly: false, warning: null }
  try {
    const j = JSON.parse(raw)
    if (!j || j.v !== 2 || !Array.isArray(j.trips)) throw new Error()
    const ok = (j.trips.filter(validTrip) as Trip[]).map(migrate)
    const deleted = j.deleted && typeof j.deleted === 'object' ? j.deleted as Record<string, number> : {}
    if (ok.length !== j.trips.length) return { trips: ok, deleted, memoryOnly: true, warning: `有 ${j.trips.length - ok.length} 筆旅程資料格式不正確，已略過。目前在記憶體中運作，不會覆寫原資料。` }
    return { trips: ok, deleted, memoryOnly: false, warning: null }
  } catch {
    return { trips: [], deleted: {}, memoryOnly: true, warning: '儲存的資料無法讀取。目前在記憶體中運作，不會覆寫原資料。' }
  }
}

interface State extends Loaded {
  writeError: boolean
  add: (t: Trip) => string
  update: (id: string, fn: (t: Trip) => void) => void
  remove: (id: string) => void
  duplicate: (id: string) => string | undefined
  setContent: (id: string, p: ParsedImport) => void
  replaceAll: (trips: Trip[], deleted: Record<string, number>) => void
  dismissWarning: () => void
}

export const useStore = create<State>((set, get) => {
  const init = load()
  const persist = (trips: Trip[], deleted: Record<string, number>) => {
    if (get()?.memoryOnly ?? init.memoryOnly) return
    try { localStorage.setItem(KEY, JSON.stringify({ v: 2, trips, deleted })); if (get().writeError) set({ writeError: false }) }
    catch { set({ writeError: true }) }
  }
  const commit = (trips: Trip[], deleted = get().deleted) => { set({ trips, deleted }); persist(trips, deleted) }
  if (!init.memoryOnly) setTimeout(() => persist(init.trips, init.deleted), 0)

  try {
    window.addEventListener('storage', e => {
      if (e.key !== KEY || get().memoryOnly) return
      const l = load()
      if (!l.memoryOnly) set({ trips: l.trips, deleted: l.deleted })
    })
  } catch { /* ignore */ }

  return {
    ...init,
    writeError: false,
    add: t => { commit([t, ...get().trips]); return t.id },
    update: (id, fn) => commit(get().trips.map(t => { if (t.id !== id) return t; const c = deepClone(t); fn(c); c.updatedAt = Date.now(); return c })),
    remove: id => commit(get().trips.filter(t => t.id !== id), { ...get().deleted, [id]: Date.now() }),
    replaceAll: (trips, deleted) => commit(trips, deleted),
    duplicate: id => {
      const t = get().trips.find(x => x.id === id); if (!t) return
      const c = deepClone(t)
      const itemMap = new Map<string, string>()
      c.content.items.forEach(it => { const n = uid(); itemMap.set(it.id, n); it.id = n
        const optMap = new Map<string, string>()
        it.options.forEach(o => { const no = uid(); optMap.set(o.id, no); o.id = no })
        c.plan.filter(e => e.ref === n || itemMap.get(e.ref ?? '') === n).forEach(e => {
          for (const k of Object.keys(e.sel) as (keyof typeof e.sel)[]) { const v = e.sel[k]; if (v && optMap.has(v)) e.sel[k] = optMap.get(v) }
        })
      })
      c.plan.forEach(e => { if (e.ref && itemMap.has(e.ref)) e.ref = itemMap.get(e.ref) })
      const checkMap = new Map<string, string>()
      c.content.checklist.forEach(x => { const n = uid(); checkMap.set(x.id, n); x.id = n })
      c.extraChecks.forEach(x => { const n = uid(); checkMap.set(x.id, n); x.id = n })
      c.hiddenChecks = (c.hiddenChecks ?? []).map(k => checkMap.get(k) ?? k)
      c.checks = Object.fromEntries(Object.entries(c.checks).map(([k, v]) => [checkMap.get(k) ?? k, v]))
      c.plan.forEach(e => { e.id = uid() })
      c.id = uid(); c.meta.name = c.meta.name + '（複製）'; c.createdAt = c.updatedAt = Date.now()
      commit([c, ...get().trips]); return c.id
    },
    setContent: (id, p) => get().update(id, t => {
      t.content = p.content
      t.plan = buildPlan(p.content)
      t.checks = {}
      t.hiddenChecks = []
      t.dayEdits = {}
      t.meta.days = Math.max(1, p.content.days.length)
      if (p.title && !t.meta.name) t.meta.name = p.title
      if (t.meta.transport !== 'both') t.mode = t.meta.transport
      t.dayModes = initDayModes(t.meta, p.content.days.length, t.mode, t.dayModes)
    }),
    dismissWarning: () => set({ warning: null }),
  }
})
