import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Sparkles, Square } from 'lucide-react'
import type { Trip } from '@/lib/types'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label, Textarea } from '@/components/ui/input'
import { buildPrompt } from '@/lib/prompt'
import { parseTripJson, type ParsedImport } from '@/lib/parse'
import { copyText, getAI } from '@/lib/platform'
import { Confirm } from './Confirm'
import { DriveImportButton, driveImportAvailable } from './DriveImportButton'

export function AiDialog({ trip, open, onOpenChange, onImport }: {
  trip: Trip; open: boolean; onOpenChange: (o: boolean) => void; onImport: (p: ParsedImport) => void
}) {
  const prompt = buildPrompt(trip.meta, trip.people)
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null)
  const [json, setJson] = useState('')
  const [err, setErr] = useState('')
  const [pending, setPending] = useState<ParsedImport | null>(null)
  const [ai, setAi] = useState<Awaited<ReturnType<typeof getAI>>>(null)
  const [running, setRunning] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const promptRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => { getAI().then(setAi) }, [])
  useEffect(() => { if (!open) { abort.current?.abort(); setErr(''); setCopied(null) } }, [open])

  const doCopy = async () => {
    const ok = await copyText(prompt)
    setCopied(ok ? 'ok' : 'fail')
    if (!ok) promptRef.current?.select()
  }
  const tryImport = (text: string) => {
    setErr('')
    try {
      const p = parseTripJson(text)
      if (trip.content.items.length) setPending(p)
      else { onImport(p); onOpenChange(false) }
    } catch (e) { setErr((e as Error).message) }
  }
  const runAi = async () => {
    if (!ai) return
    const ctl = new AbortController(); abort.current = ctl
    setRunning(true); setErr(''); setJson('')
    try {
      const r = await ai(prompt + '\n\n（如果你無法上網查詢，就依你所知規劃，並把無法確認的營業資訊 status 標成 warn。）', {
        modelTier: 'complex', signal: ctl.signal, onText: ({ text }) => setJson(text),
      })
      setJson(r.text)
      tryImport(r.text)
    } catch (e) {
      const x = e as { code?: string; message?: string }
      if (!ctl.signal.aborted) setErr(x.code === 'rate_limited' ? 'AI 使用次數暫時用完，請稍後再試，或改用上面的複製提示詞流程。' : x.code === 'not_granted' ? '沒有取得 AI 使用授權。' : 'AI 規劃失敗：' + (x.message ?? '請再試一次'))
    } finally { setRunning(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="交給 AI 規劃" description="三個步驟：複製提示詞 → 貼到 AI → 貼回結果" className="max-w-2xl">
        <ol className="grid gap-5">
          <li className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="prompt" className="text-ink"><span className="num mr-2 text-mute">1</span>複製依需求產生的提示詞</Label>
              <Button size="sm" variant="outline" onClick={doCopy}>{copied === 'ok' ? <><Check />已複製</> : <><Copy />複製</>}</Button>
            </div>
            <Textarea id="prompt" ref={promptRef} readOnly value={prompt} className="h-36 font-mono text-xs leading-relaxed" />
            {copied === 'fail' && <p role="alert" className="text-sm text-bad">無法自動複製，已幫你選取全文，請手動複製。</p>}
          </li>
          <li className="grid gap-1">
            <p className="text-sm"><span className="num mr-2 text-mute">2</span>貼到有網路搜尋的 AI 助手（例如 Gemini 或開啟網頁搜尋的 Claude）並送出。</p>
            {driveImportAvailable() && <p className="text-xs text-mute">用 Gemini 的話：在回覆下方按「分享與匯出 → 匯出至文件」，再回來按下方「從雲端硬碟讀取」選那份文件，就不用複製貼上。</p>}
          </li>
          <li className="grid gap-2">
            <Label htmlFor="json" className="text-ink"><span className="num mr-2 text-mute">3</span>把 AI 回覆的 JSON 貼在這裡</Label>
            <Textarea id="json" value={json} onChange={e => setJson(e.target.value)} placeholder='{"title": "...", "days": [...], ...}' className="h-36 font-mono text-xs" />
            {err && <p role="alert" className="text-sm text-bad">{err}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              {ai && (running
                ? <Button variant="outline" onClick={() => abort.current?.abort()}><Square />停止</Button>
                : <Button variant="outline" onClick={runAi}><Sparkles />直接用 AI 規劃</Button>)}
              <DriveImportButton onText={t => { setJson(t); tryImport(t) }} onError={setErr} />
              <Button onClick={() => tryImport(json)} disabled={!json.trim() || running}>匯入</Button>
            </div>
            {ai && <p className="text-xs text-mute">「直接用 AI 規劃」不會上網查證，營業時間與價格請再確認；需要最新資訊時用上面的三步驟。</p>}
            {running && <p className="text-sm text-mute" role="status">AI 規劃中，約需一兩分鐘…</p>}
          </li>
        </ol>
        <Confirm open={!!pending} onOpenChange={o => !o && setPending(null)} title="要取代目前的行程嗎？"
          body="匯入後會以新的規劃取代目前內容，你做過的調整與勾選會清掉。" confirmLabel="取代"
          onConfirm={() => { if (pending) { onImport(pending); setPending(null); onOpenChange(false) } }} />
      </DialogContent>
    </Dialog>
  )
}
