import { create } from 'zustand'
import { library, versions, type Data, type Reason } from './library'
import { validTrips, validDeleted, validTrip, metaSchema } from './schema'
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
  if (!metaSchema.safeParse(mm).success) throw Error('旅程基本資料格式有誤')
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

export { validTrip } from './schema'
const MARKER = 'trip-notes-indexed'
function loadLegacy(): Data {
  if (localStorage.getItem(MARKER)) throw Error('無法找到已遷移的資料庫，已暫停同步。')
  const raw = localStorage.getItem(KEY)
  if (raw === null) return { trips: [sampleTrip()], deleted: {} }
  const j = JSON.parse(raw)
  if (j?.v !== 2 || !validTrips(j.trips) || !validDeleted(j.deleted ?? {}))
    throw Error('舊資料格式異常，已停止遷移並保留原始資料。')
  return { trips: j.trips.map(migrate), deleted: j.deleted ?? {} }
}

interface State extends Data {
  memoryOnly: boolean
  warning: string | null
  writeError: boolean
  saving: boolean
  baseline: Record<string, number>
  syncedAt: number | null
  add: (t: Trip) => string
  restore: (trips: Trip[]) => void
  update: (id: string, fn: (t: Trip) => void, reason?: Reason) => void
  remove: (id: string) => void
  duplicate: (id: string) => string | undefined
  setContent: (id: string, p: ParsedImport) => void
  replaceAll: (trips: Trip[], deleted: Record<string, number>) => void
  dismissWarning: () => void
}

let generation = 0
let queue = Promise.resolve()
export async function flush() {
  let current
  do { current = queue; await current } while (queue !== current)
  const s = useStore.getState()
  if (s.memoryOnly || s.writeError) throw Error('本機尚未安全儲存，已暫停同步。')
}

export async function checkGeneration() {
  const current = await library.info.get('library')
  if (!current || current.generation !== generation) throw Error('其他分頁已更新旅程，請重新整理後再同步。')
}

export async function acknowledge(data: Data, time: number) {
  if (useStore.getState().trips !== data.trips || useStore.getState().deleted !== data.deleted) return false
  if (!await library.acknowledge(generation, data, time)) return false
  useStore.setState({ baseline: versions(data), syncedAt: time })
  return useStore.getState().trips === data.trips
}

export const useStore = create<State>((set, get) => {
  const commit = (trips: Trip[], deleted = get().deleted, reason: Reason = 'edit') => {
    const before = get()
    const after = { trips, deleted }
    if (before.memoryOnly || before.writeError) { set(after); return }
    set({ ...after, saving: true })
    queue = queue.then(async () => {
      if (get().writeError) return
      generation = await library.save(generation, before, after, reason)
      if (get().trips === trips) set({ saving: false })
    }).catch(e => set({ writeError: true, saving: false, warning: e.message }))
  }

  return {
    trips: [], deleted: {}, baseline: {}, syncedAt: null, warning: null, memoryOnly: false, saving: false,
    writeError: false,
    add: t => { commit([t, ...get().trips]); return t.id },
    restore: trips => {
      if (!validTrips(trips)) throw Error('備份資料格式錯誤')
      const now = Date.now()
      const copies = trips.map(t => migrate({ ...deepClone(t), id: uid(), createdAt: now, updatedAt: now,
        meta: { ...t.meta, name: t.meta.name.replace(/（還原）$/, '') + '（還原）' } }))
      commit([...copies, ...get().trips])
    },
    update: (id, fn, reason) => commit(get().trips.map(t => {
      if (t.id !== id) return t
      const c = deepClone(t)
      fn(c)
      c.updatedAt = Math.max(Date.now(), t.updatedAt + 1)
      return c
    }), get().deleted, reason),
    remove: id => commit(get().trips.filter(t => t.id !== id), { ...get().deleted, [id]: Math.max(Date.now(), get().trips.find(t => t.id === id)?.updatedAt ?? 0, get().deleted[id] ?? 0) }),
    replaceAll: (trips, deleted) => commit(trips, deleted, 'sync'),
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
    }, 'import'),
    dismissWarning: () => set({ warning: null }),
  }
})

// Mount React and start Drive only after the first transaction commits.
async function hydrate() {
  const { index, trips } = await library.initialize(loadLegacy)
  const current = useStore.getState()
  if (current.saving || current.writeError || index.generation < generation) return
  generation = index.generation
  useStore.setState({ trips: trips.map(migrate), deleted: index.deleted, baseline: index.baseline, syncedAt: index.lastSync })
  try { localStorage.setItem(MARKER, '1') } catch { /* IndexedDB remains authoritative */ }
}

export const ready = hydrate().catch(e => {
  let trips: Trip[] = []
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (Array.isArray(raw?.trips)) {
      const unique = new Map<string, Trip>()
      for (const t of raw.trips) if (validTrip(t)) unique.set(t.id, migrate(t))
      trips = [...unique.values()]
    }
  } catch { /* keep damaged data intact */ }
  useStore.setState({ memoryOnly: true, trips, warning: '無法開啟旅程庫，僅顯示可讀取的舊資料。修改不會保存或同步。' + e.message })
})

if (typeof window !== 'undefined') {
  window.addEventListener('focus', async () => {
    await ready
    const s = useStore.getState()
    if (s.memoryOnly || s.writeError || s.saving) return
    try {
      const index = await library.info.get('library')
      if (index && index.generation !== generation) await hydrate()
    } catch { useStore.setState({ warning: '無法檢查其他分頁的更新，請重新整理。' }) }
  })
}
