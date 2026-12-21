/* Google Drive 自動同步：本機修改 → 1.5 秒後「下載雲端 → 合併 → 上傳」。以每個旅程的 updatedAt 較新者為準，刪除用時間戳記同步。 */
import { create } from 'zustand'
import type { Trip } from './types'
import { migrate, useStore, validTrip } from './store'
import { AuthError, download, getClientId, hasValidToken, signIn, signOut, upload, wasConnected } from './gdrive'

export type SyncStatus = 'off' | 'syncing' | 'synced' | 'needs-auth' | 'error'
interface S { status: SyncStatus; lastSync: number | null; error: string | null
  connect: () => Promise<void>; disconnect: () => void; syncNow: () => Promise<void> }

interface Data { trips: Trip[]; deleted: Record<string, number> }

export function merge(a: Data, b: Data): Data {
  const deleted: Record<string, number> = { ...a.deleted }
  for (const [k, v] of Object.entries(b.deleted)) deleted[k] = Math.max(deleted[k] ?? 0, v)
  const map = new Map<string, Trip>()
  for (const t of [...a.trips, ...b.trips]) { const o = map.get(t.id); if (!o || t.updatedAt > o.updatedAt) map.set(t.id, t) }
  const trips = [...map.values()].filter(t => !(deleted[t.id] && deleted[t.id] >= t.updatedAt))
  return { trips, deleted }
}

let applying = false, running = false, again = false
let timer: ReturnType<typeof setTimeout> | undefined

export const useSync = create<S>((set, get) => ({
  status: wasConnected() ? (hasValidToken() ? 'syncing' : 'needs-auth') : 'off',
  lastSync: null, error: null,
  connect: async () => {
    set({ status: 'syncing', error: null })
    try { await signIn(); await get().syncNow() }
    catch (e) { set({ status: wasConnected() ? 'needs-auth' : 'off', error: (e as Error).message }) }
  },
  disconnect: () => { signOut(); set({ status: 'off', lastSync: null, error: null }) },
  syncNow: async () => {
    if (!getClientId()) return
    if (!hasValidToken()) { if (wasConnected() || get().status !== 'off') set({ status: 'needs-auth' }); return }
    if (running) { again = true; return }
    running = true; set({ status: 'syncing', error: null })
    try {
      const raw = await download() as { trips?: unknown[]; deleted?: Record<string, number> } | null
      if (raw && !raw.trips?.every(t => validTrip(t) && Number.isFinite(t.updatedAt))) {
        throw new Error('雲端旅程資料不完整，已停止同步並保留原檔。')
      }
      const remote: Data = {
        trips: Array.isArray(raw?.trips) ? (raw!.trips.filter(validTrip) as Trip[]).map(migrate) : [],
        deleted: raw?.deleted && typeof raw.deleted === 'object' ? raw.deleted : {},
      }
      const st = useStore.getState()
      const m = merge({ trips: st.trips, deleted: st.deleted }, remote)
      // 只有內容不同才寫回本機
      const sig = (d: Data) => JSON.stringify(d.trips.map(t => [t.id, t.updatedAt]).sort()) + JSON.stringify(d.deleted)
      if (sig(m) !== sig({ trips: st.trips, deleted: st.deleted })) {
        const order = new Map(st.trips.map((t, i) => [t.id, i]))
        m.trips.sort((x, y) => (order.get(x.id) ?? -1) - (order.get(y.id) ?? -1))
        applying = true; st.replaceAll(m.trips, m.deleted); applying = false
      }
      if (raw == null || sig(m) !== sig(remote)) await upload({ v: 2, app: 'trip-notes', savedAt: new Date().toISOString(), trips: m.trips, deleted: m.deleted })
      set({ status: 'synced', lastSync: Date.now() })
    } catch (e) {
      set(e instanceof AuthError ? { status: 'needs-auth', error: (e as Error).message } : { status: 'error', error: (e as Error).message })
    } finally {
      running = false
      if (again) { again = false; void get().syncNow() }
    }
  },
}))

/* 本機有修改就排程同步 */
useStore.subscribe((s, p) => {
  if (applying || (s.trips === p.trips && s.deleted === p.deleted)) return
  const st = useSync.getState().status
  if (st === 'off') return
  clearTimeout(timer)
  timer = setTimeout(() => void useSync.getState().syncNow(), 1500)
})

/* 開啟時、回到這個分頁時，拉一次雲端 */
if (wasConnected()) setTimeout(() => void useSync.getState().syncNow(), 300)
try {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wasConnected() && hasValidToken()) void useSync.getState().syncNow()
  })
} catch { /* ignore */ }
