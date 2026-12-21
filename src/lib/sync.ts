/* Google Drive 自動同步：本機修改 → 1.5 秒後「下載雲端 → 合併 → 上傳」。以每個旅程的 updatedAt 較新者為準，刪除用時間戳記同步。 */
import { create } from 'zustand'
import { library, versions, type Data } from './library'
import type { Trip } from './types'
import { validDeleted, validTrips } from './schema'
import { acknowledge, checkGeneration, flush, migrate, ready, useStore } from './store'
import { AuthError, currentToken, DriveChanged, download, getClientId, hasValidToken, signIn, signOut, upload, wasConnected } from './gdrive'

export type SyncStatus = 'off' | 'syncing' | 'synced' | 'needs-auth' | 'error' | 'pending'
interface S { status: SyncStatus; lastSync: number | null; error: string | null
  connect: () => Promise<void>; disconnect: () => void; syncNow: () => Promise<void> }

// Preserve an unseen Drive edit even if the newer local timestamp wins.
// Remote winners are already archived by the local transaction before replacement.
export function displaced(remote: Data, merged: Data, base: Record<string, number>) {
  const kept = new Map(merged.trips.map(t => [t.id, t]))
  return remote.trips.filter(t => {
    const winner = kept.get(t.id)
    if (winner === t || (t.id === 'sample-doto' && t.updatedAt === 1)) return false
    if (winner?.updatedAt === t.updatedAt) return JSON.stringify(t) !== JSON.stringify(winner)
    return base[t.id] !== t.updatedAt
  })
}

function sig(data: Data) {
  return JSON.stringify([Object.entries(versions(data)).sort(), Object.entries(data.deleted).sort()])
}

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
    await ready
    if (!getClientId()) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      set({ status: 'pending' })
      return
    }
    if (!hasValidToken()) { if (wasConnected() || get().status !== 'off') set({ status: 'needs-auth' }); return }
    if (running) { again = true; return }
    const token = currentToken()
    if (!token) return
    clearTimeout(timer)
    running = true; set({ status: 'syncing', error: null })
    try {
      await flush()
      for (let attempt = 0; attempt < 3; attempt++) {
        const { file, data: raw } = await download(token)
        if (token !== currentToken()) return
        const trips = raw?.trips ?? []
        if (!validTrips(trips) || !validDeleted(raw?.deleted ?? {}))
          throw new Error('雲端旅程無效或重複，已停止同步。')
        const remote: Data = { trips: trips.map(migrate), deleted: raw?.deleted ?? {} }
        await flush()
        const st = useStore.getState()
        const m = merge(st, remote)
        const conflicts = displaced(remote, m, st.baseline)
        for (const t of conflicts) await library.snapshot(t, 'conflict')
        if (token !== currentToken()) return
        if (st.trips !== useStore.getState().trips) { again = true; return }
        if (sig(m) !== sig(st)) {
          const order = new Map(st.trips.map((t, i) => [t.id, i]))
          m.trips.sort((x, y) => (order.get(x.id) ?? -1) - (order.get(y.id) ?? -1))
          applying = true
          try { st.replaceAll(m.trips, m.deleted) } finally { applying = false }
        }
        const saved = useStore.getState()
        await flush()
        await checkGeneration()
        if (token !== currentToken()) return
        if (saved.trips !== useStore.getState().trips) { again = true; return }
        if (raw == null || conflicts.length || sig(m) !== sig(remote)) {
          try {
            await upload({ v: 2, app: 'trip-notes', savedAt: new Date().toISOString(), trips: m.trips, deleted: m.deleted }, file, token)
          } catch (err) {
            if (err instanceof DriveChanged && token === currentToken() && attempt < 2) continue
            throw err
          }
        }
        if (token !== currentToken()) return
        const now = Date.now()
        if (!await acknowledge(saved, now)) {
          if (saved.trips !== useStore.getState().trips) { again = true; return }
          throw Error('其他分頁已更新資料，請重新整理。')
        }
        if (token !== currentToken()) return
        if (conflicts.length) useStore.setState({ warning: '雲端有不同版本，已將副本保存在資料管理的版本紀錄。' })
        set({ status: 'synced', lastSync: now })
        break
      }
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
  if (st === 'off' || st === 'needs-auth' || s.memoryOnly || s.writeError) return
  if (st !== 'syncing') useSync.setState({ status: 'pending' })
  clearTimeout(timer)
  timer = setTimeout(() => void useSync.getState().syncNow(), 1500)
})

/* 開啟時、回到這個分頁時，拉一次雲端 */
void ready.then(() => {
  const s = useStore.getState()
  if (s.memoryOnly) { useSync.setState({ status: 'off' }); return }
  if (wasConnected()) {
    useSync.setState({ lastSync: s.syncedAt })
    void useSync.getState().syncNow()
  }
})
try {
  window.addEventListener('online', () => {
    if (useSync.getState().status !== 'off') void useSync.getState().syncNow()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wasConnected() && Date.now() - (useSync.getState().lastSync ?? 0) > 30000) void useSync.getState().syncNow()
  })
} catch { /* ignore */ }
