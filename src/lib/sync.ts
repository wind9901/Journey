/* Google Drive 自動同步：本機修改 → 1.5 秒後「下載雲端 → 合併 → 上傳」。以每個旅程的 updatedAt 較新者為準，刪除用時間戳記同步。 */
import { create } from 'zustand'
import type { Trip } from './types'
import { migrate, useStore, validTrip } from './store'
import { AuthError, currentToken, DriveChanged, download, getClientId, hasValidToken, signIn, signOut, upload, wasConnected } from './gdrive'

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
  disconnect: () => { clearTimeout(timer); again = false; signOut(); set({ status: 'off', lastSync: null, error: null }) },
  syncNow: async () => {
    if (!getClientId()) return
    if (!hasValidToken()) { if (wasConnected() || get().status !== 'off') set({ status: 'needs-auth' }); return }
    if (running) { again = true; return }
    const token = currentToken()
    if (!token) return
    clearTimeout(timer)
    running = true; set({ status: 'syncing', error: null })
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const { file, data: raw } = await download(token)
        if (token !== currentToken()) return
        const trips = raw?.trips.filter(validTrip) ?? []
        if (raw && new Set(trips.map(t => t.id)).size !== raw.trips.length)
          throw new Error('雲端旅程無效或重複，已停止同步。')
        const remote: Data = { trips: trips.map(migrate), deleted: raw?.deleted ?? {} }
        const st = useStore.getState()
        if (st.memoryOnly || !st.trips.every(validTrip)) throw new Error('本機資料異常，請先備份。')
        const m = merge({ trips: st.trips, deleted: st.deleted }, remote)
        // 只有內容不同才寫回本機
        const sig = (d: Data) => JSON.stringify(d.trips.map(t => [t.id, t.updatedAt]).sort()) + JSON.stringify(d.deleted)
        if (sig(m) !== sig({ trips: st.trips, deleted: st.deleted })) {
          const order = new Map(st.trips.map((t, i) => [t.id, i]))
          m.trips.sort((x, y) => (order.get(x.id) ?? -1) - (order.get(y.id) ?? -1))
          // Preserve the previous local state before accepting remote replacements or deletions.
          const lost = st.trips.filter(t => !m.trips.includes(t))
          if (lost.length) localStorage.setItem('trip-notes-recovery', JSON.stringify(lost))
          applying = true
          try { st.replaceAll(m.trips, m.deleted) } finally { applying = false }
        }
        if (raw == null || sig(m) !== sig(remote)) {
          try {
            await upload({ v: 2, app: 'trip-notes', savedAt: new Date().toISOString(), trips: m.trips, deleted: m.deleted }, file, token)
          } catch (err) {
            if (err instanceof DriveChanged && token === currentToken() && attempt < 2) continue
            throw err
          }
        }
        break
      }
      if (token !== currentToken()) return
      set({ status: 'synced', lastSync: Date.now() })
    } catch (e) {
      if (get().status === 'off' || (token !== currentToken() && currentToken())) return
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
  window.addEventListener('online', () => {
    if (useSync.getState().status !== 'off') void useSync.getState().syncNow()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wasConnected() && Date.now() - (useSync.getState().lastSync ?? 0) > 30000) void useSync.getState().syncNow()
  })
} catch { /* ignore */ }
