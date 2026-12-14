import { useState } from 'react'
import { Cloud, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getClientId, pickDriveFile, readDriveFile } from '@/lib/gdrive'
import { MAPS_KEY } from '@/lib/gmaps'

export const driveImportAvailable = () => import.meta.env.VITE_ROUTER !== 'memory' && !!getClientId() && !!MAPS_KEY

/** 從雲端硬碟選 Gemini 產生的行程（Google 文件／JSON），讀出文字交給 onText */
export function DriveImportButton({ onText, onError, label = '從雲端硬碟讀取' }: { onText: (t: string, name: string) => void; onError: (m: string) => void; label?: string }) {
  const [busy, setBusy] = useState(false)
  if (!driveImportAvailable()) return null
  return (
    <Button variant="outline" disabled={busy} onClick={async () => {
      setBusy(true)
      try {
        const f = await pickDriveFile(MAPS_KEY)
        if (f) onText(await readDriveFile(f), f.name)
      } catch (e) {
        const m = String((e as Error)?.message ?? e)
        onError(/403|Picker|developer key|API key/i.test(m) ? '無法開啟雲端硬碟：請確認 Google Cloud 已啟用 Google Picker API，並在金鑰的 API 限制加勾它' : m)
      } finally { setBusy(false) }
    }}>{busy ? <Loader2 className="animate-spin" /> : <Cloud />}{label}</Button>
  )
}
