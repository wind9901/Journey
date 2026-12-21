import { useState } from 'react'
import { Cloud, CloudOff, ExternalLink, Loader2, RefreshCw } from 'lucide-react'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { useSync } from '@/lib/sync'
import { envClientId, FILE_NAME, fileUrl, getClientId, setClientId } from '@/lib/gdrive'
import { cn } from '@/lib/utils'

const LABEL = { off: '未同步', pending: '等待同步', syncing: '同步中', synced: '已同步', 'needs-auth': '需要重新連線', error: '同步失敗' } as const

export function SyncButton() {
  const { status } = useSync()
  const [open, setOpen] = useState(false)
  const Icon = status === 'syncing' ? Loader2 : status === 'off' ? CloudOff : Cloud
  return (
    <>
      <Button variant="ghost" size="icon" onClick={() => setOpen(true)} aria-label={`Google Drive 同步：${LABEL[status]}`} title={`Google Drive：${LABEL[status]}`} className="relative">
        <Icon className={cn(status === 'syncing' && 'animate-spin', status === 'off' && 'text-mute')} />
        {(status === 'needs-auth' || status === 'error') && <span className="absolute right-2 top-2 size-2 rounded-full bg-warn" aria-hidden />}
        {status === 'synced' && <span className="absolute right-2 top-2 size-2 rounded-full bg-ok" aria-hidden />}
      </Button>
      <SyncDialog open={open} onOpenChange={setOpen} />
    </>
  )
}

export function SyncDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { status, lastSync, error, connect, disconnect, syncNow } = useSync()
  const [cid, setCid] = useState(getClientId())
  const [editing, setEditing] = useState(!getClientId())
  const hasCid = !!getClientId()
  const url = fileUrl()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Google Drive 同步" description="行程存成你雲端硬碟裡的一個檔案，手機和電腦登入同一個 Google 帳號就會自動同步。">
        {hasCid && !editing && (
          <div className="grid gap-3">
            <div className="rounded-lg bg-soft p-3 text-sm">
              <p>狀態：<span className="font-medium">{LABEL[status]}</span>{lastSync && <span className="text-mute">・{new Date(lastSync).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })}</span>}</p>
              {status !== 'off' && <p className="mt-1 text-mute">檔案：{FILE_NAME}</p>}
              {error && <p role="alert" className="mt-1 text-bad">{error}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {status === 'off' && <Button onClick={connect}><Cloud />連線 Google Drive</Button>}
              {status === 'needs-auth' && <Button onClick={connect}><Cloud />重新連線</Button>}
              {(status === 'synced' || status === 'pending' || status === 'error') && <Button onClick={() => syncNow()}><RefreshCw />立即同步</Button>}
              {url && status !== 'off' && <Button variant="outline" asChild><a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink />在雲端硬碟開啟</a></Button>}
              {status !== 'off' && <Button variant="ghost" className="text-mute" onClick={disconnect}>中斷連線</Button>}
            </div>
            <p className="text-xs text-mute">只會存取這個 app 自己建立的檔案，看不到你雲端硬碟的其他內容。Google 授權約 1 小時過期，過期後按「重新連線」即可，期間的修改會先存在本機，連線後自動合併。</p>
            {!envClientId && <button type="button" className="justify-self-start text-xs text-mute underline" onClick={() => setEditing(true)}>更換用戶端 ID</button>}
          </div>
        )}
        {(!hasCid || editing) && (
          <form className="grid gap-3" onSubmit={e => { e.preventDefault(); setClientId(cid); setEditing(false) }}>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm">
              <li>到 Google Cloud Console 建立專案，在「API 和服務 → 程式庫」啟用 <b>Google Drive API</b>。</li>
              <li>到「Google Auth Platform」設定同意畫面：目標對象選「外部」，在「測試使用者」加入你的 Gmail。</li>
              <li>到「用戶端 → 建立用戶端」，類型選「網頁應用程式」，「已授權的 JavaScript 來源」填這個網站的網址：<code className="break-all rounded bg-soft px-1 text-xs">{location.origin}</code></li>
              <li>把用戶端 ID（結尾是 .apps.googleusercontent.com）貼到下面。</li>
            </ol>
            <div className="grid gap-1">
              <Label htmlFor="gcid">Google 用戶端 ID</Label>
              <Input id="gcid" value={cid} onChange={e => setCid(e.target.value)} placeholder="xxxx.apps.googleusercontent.com" spellCheck={false} />
            </div>
            <p className="text-xs text-mute">用戶端 ID 不是密碼，放在網頁裡是安全的。登入時 Google 會提示「這個應用程式未經驗證」，因為是你自己建立的，按「繼續」即可。</p>
            <div className="flex justify-end gap-2">
              {hasCid && <Button variant="outline" onClick={() => setEditing(false)}>取消</Button>}
              <Button type="submit" disabled={!/\.apps\.googleusercontent\.com$/.test(cid.trim())}>儲存</Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
