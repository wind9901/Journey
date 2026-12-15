/* 從 Gemini 回來後顯示在畫面底部：貼上 Gemini 回覆即可匯入 */
import { useEffect, useState } from 'react'
import { ClipboardPaste, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DriveImportButton } from './DriveImportButton'
import { parseTripJson, type ParsedImport } from '@/lib/parse'
import { clearGemini, geminiPending, openGemini } from '@/lib/gemini'
import { buildPrompt } from '@/lib/prompt'
import type { Trip } from '@/lib/types'
import { toast } from '@/lib/toast'

export function GeminiBar({ trip, onImport, onOpenDialog }: { trip: Trip; onImport: (p: ParsedImport) => void; onOpenDialog: () => void }) {
  const [show, setShow] = useState(() => geminiPending(trip.id))
  const [err, setErr] = useState('')
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible' && geminiPending(trip.id)) setShow(true) }
    document.addEventListener('visibilitychange', on); window.addEventListener('focus', on)
    return () => { document.removeEventListener('visibilitychange', on); window.removeEventListener('focus', on) }
  }, [trip.id])
  if (!show) return null
  const done = (text: string) => {
    setErr('')
    try { const p = parseTripJson(text); clearGemini(); setShow(false); onImport(p) }
    catch (e) { setErr(`讀不到行程 JSON：${(e as Error).message}。請在 Gemini 回覆的 JSON 區塊按「複製」後再試。`) }
  }
  const paste = async () => {
    try { const t = await navigator.clipboard.readText(); if (!t.trim()) throw new Error('剪貼簿是空的'); done(t) }
    catch (e) { setErr((e as Error).message?.includes('JSON') ? (e as Error).message : '無法讀取剪貼簿，請允許貼上，或改用「交給 AI 規劃」手動貼上。') }
  }
  return (
    <div role="region" aria-label="匯入 Gemini 規劃" className="gemini-bar fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:px-6">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2">
        <Sparkles className="size-5 shrink-0 text-accent" aria-hidden />
        <p className="min-w-0 flex-1 text-sm">
          <span className="font-medium">Gemini 規劃好了嗎？</span>
          <span className="text-mute">在回覆的 JSON 按「複製」，回來按貼上。若 Gemini 沒自動帶入提示詞，直接在輸入框貼上即可。</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={paste}><ClipboardPaste />貼上並匯入</Button>
          <DriveImportButton onText={done} onError={setErr} label="雲端硬碟" />
          <Button variant="outline" onClick={() => { const r = openGemini(buildPrompt(trip.meta, trip.people), trip.id); r.copied.then(ok => toast(ok ? '已重新複製提示詞' : '請手動複製提示詞')) }}>再開一次</Button>
          <Button variant="ghost" size="icon" aria-label="關閉" onClick={() => { clearGemini(); setShow(false) }}><X /></Button>
        </div>
        {err && <p role="alert" className="basis-full text-sm text-bad">{err} <button type="button" className="underline" onClick={onOpenDialog}>手動貼上</button></p>}
      </div>
    </div>
  )
}
