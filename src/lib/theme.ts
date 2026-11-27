/* 主題：跟隨系統／淺色／深色，存在本機。 */
import { create } from 'zustand'
export type ThemeMode = 'system' | 'light' | 'dark'
const KEY = 'trip-notes-theme'
const read = (): ThemeMode => { try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'system' } catch { return 'system' } }
function apply(m: ThemeMode) {
  const root = document.documentElement
  if (m === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', m)
  const dark = m === 'dark' || (m === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.querySelectorAll('meta[name="theme-color"]').forEach(el => el.setAttribute('content', dark ? '#201f1d' : '#eae9e6'))
}
export const useTheme = create<{ mode: ThemeMode; set: (m: ThemeMode) => void }>(set => ({
  mode: read(),
  set: m => { try { localStorage.setItem(KEY, m) } catch { /* ignore */ } apply(m); set({ mode: m }) },
}))
apply(read())
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => apply(useTheme.getState().mode)) } catch { /* ignore */ }
