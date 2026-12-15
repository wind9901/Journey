/* 不用 API 直接請 Gemini 規劃：帶著提示詞打開 Gemini（網址帶入＋自動複製），回到たびログ後一鍵貼上匯入 */
import { copyText } from './platform'

const KEY = 'tabilog-gemini-pending'
export const GEMINI_URL = 'https://gemini.google.com/app'

/** 必須在點擊事件裡同步呼叫（避免新分頁被擋） */
export function openGemini(prompt: string, tripId: string): { opened: boolean; copied: Promise<boolean> } {
  let copying: Promise<boolean>
  try { copying = navigator.clipboard.writeText(prompt).then(() => true, () => false) } catch { copying = Promise.resolve(false) }
  const enc = encodeURIComponent(prompt)
  const url = enc.length < 7000 ? `${GEMINI_URL}?q=${enc}` : GEMINI_URL
  const w = window.open(url, '_blank')
  try { if (w) w.opener = null } catch { /* ignore */ }
  try { sessionStorage.setItem(KEY, JSON.stringify({ id: tripId, at: Date.now() })) } catch { /* ignore */ }
  return { opened: !!w, copied: copying.then(ok => ok || copyText(prompt)) }
}

export function geminiPending(tripId: string) {
  try {
    const p = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { id: string; at: number } | null
    return !!p && p.id === tripId && Date.now() - p.at < 3 * 3600_000
  } catch { return false }
}
export function clearGemini() { try { sessionStorage.removeItem(KEY) } catch { /* ignore */ } }
