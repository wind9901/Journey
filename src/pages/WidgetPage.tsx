import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, Cloud, Copy, ExternalLink, RefreshCw, Smartphone } from 'lucide-react'
import { WidgetPicker } from '@/components/WidgetPicker'
import { AppHeader } from '@/components/AppHeader'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { getFileId } from '@/lib/gdrive'
import { useStore } from '@/lib/store'
import { useSync } from '@/lib/sync'
import { copyText } from '@/lib/platform'
import { toast } from '@/lib/toast'
import { CONFIG_PROPERTY, driveSource, phoneSource, newWidgetSecret, validWidgetSecret, validWidgetUrl, widgetConfig, phoneConfig, widgetRequest, testPhoneConnection, type WidgetStatus } from '@/lib/widget'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="grid min-w-0 gap-3 rounded-lg border border-line bg-card p-4 sm:p-6">
    <h2 className="font-serif text-lg font-bold">{title}</h2>{children}
  </section>
}

async function copy(value: string, label: string) {
  if (await copyText(value)) toast('已複製' + label)
  else toast('無法複製，請確認瀏覽器允許使用剪貼簿。', 'bad')
}

export function WidgetPage() {
  const trips = useStore(s => s.trips)
  const { status, syncNow } = useSync()
  const [params] = useSearchParams()
  const [selected, setSelected] = useState(params.get('trip') || '')
  const [cloud, setCloud] = useState(false)
  const tripId = trips.some(t => t.id === selected) ? selected : trips.find(t => t.meta.startDate && t.plan.some(e => !e.skipped))?.id || trips[0]?.id || ''
  const fileId = getFileId() || ''
  const [admin, setAdmin] = useState('')
  const [secret, setSecret] = useState('')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [current, setCurrent] = useState<WidgetStatus | null>(null)
  const [result, setResult] = useState<{ text: string; error: boolean } | null>(null)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const configured = !!fileId && !!tripId && validWidgetSecret(admin) && validWidgetSecret(secret) && admin !== secret
  const ready = !!fileId && validWidgetUrl(url) && validWidgetSecret(admin)
  // Do not leave a secret in localStorage, URL, the Drive backup or the source code.
  const invalidate = () => { setCurrent(null); setResult(null) }
  const run = async (action: 'status' | 'select' | 'phone') => {
    if (controller.current) return
    const abort = new AbortController()
    controller.current = abort
    const timeout = setTimeout(() => abort.abort(), 20000)
    setBusy(true); setResult(null)
    try {
      if (action === 'phone') {
        const name = await testPhoneConnection(url, secret, abort.signal)
        setResult({ text: '小工具讀取成功・' + name, error: false })
      } else {
        const response = await widgetRequest(url, admin, fileId, action === 'select' ? tripId : undefined, abort.signal)
        setCurrent(response)
        setResult({ text: action === 'select' ? '已切換旅程，等待 iPhone 自動更新。' : '管理連線成功。', error: false })
      }
    } catch (e) {
      setCurrent(null)
      setResult({ text: abort.signal.aborted ? '連線逾時，請再試一次。' : e instanceof TypeError
        ? '瀏覽器無法讀取回應，請確認網路、部署權限與版本。若仍失敗，可在手機預覽小工具；切換可能已生效，請重新測試確認。'
        : (e as Error).message || '連線失敗。', error: true })
    } finally {
      clearTimeout(timeout); controller.current = null; setBusy(false)
    }
  }
  return <>
    <AppHeader title="iPhone 小工具" brand />
    <div className="mx-auto grid max-w-4xl gap-6 px-4 py-6 sm:px-6 sm:py-10">
      <WidgetPicker trips={trips} selected={tripId} select={id => { setSelected(id); invalidate() }} />
      <button className="flex min-h-12 items-center gap-2 border-t border-line pt-4 text-left text-sm text-primary" aria-expanded={cloud}
        onClick={() => setCloud(!cloud)}>
        <Cloud className="size-4" />進階設定 · Google Drive 自動更新<span className="ml-auto">{cloud ? '收合' : '展開'}</span>
      </button>
      {cloud && <>
      <Section title="1. 同步上方選擇的旅程">
        <p className="break-words font-medium">{trips.find(t => t.id === tripId)?.meta.name || '尚未選擇旅程'}</p>
        <p className="text-sm text-mute">已設定雲端的使用者，可直接到第 4 步切換。若手機正在顯示本機副本，請在 Scriptable 選「使用雲端旅程」。</p>
        <div className="rounded-md bg-soft p-3 text-sm">
          <p className="flex items-center gap-2"><Cloud className="size-4 shrink-0" />{fileId ? '已自動取得 Drive 檔案 ID' : '尚未取得 Drive 檔案 ID'}</p>
          {fileId && <p className="mt-1 break-all text-xs text-mute">{fileId}</p>}
          {tripId && <p className="mt-1 break-all text-xs text-mute">旅程 ID・{tripId}</p>}
          <p className="mt-2 text-mute">請先確認右上角雲朵顯示已同步，最新行程才會出現在小工具。</p>
        </div>
        <Button variant="outline" onClick={() => void syncNow()} disabled={busy || status === 'off' || status === 'needs-auth' || status === 'syncing'}><RefreshCw />立即同步 Drive</Button>
      </Section>
      <Section title="2. 安全密鑰">
        <p className="text-sm text-mute">管理密鑰可切換旅程，小工具密鑰只能讀取目前選定的行程。第一次設定才需要產生密鑰，已安裝者請輸入之前保存的密鑰。</p>
        <Button variant="outline" disabled={busy} onClick={() => {
          if ((admin || secret) && !window.confirm('重新產生會替換畫面上的密鑰。原有部署不會自動更新，確定繼續？')) return
          try { setAdmin(newWidgetSecret()); setSecret(newWidgetSecret()); invalidate() }
          catch { toast('無法安全產生密鑰，請使用 HTTPS 網頁。', 'bad') }
        }}>產生兩組安全密鑰</Button>
        <div className="grid gap-1">
          <Label htmlFor="widget-admin">管理密鑰</Label>
          <div className="flex gap-2"><Input id="widget-admin" type="password" value={admin} disabled={busy} onChange={e => { setAdmin(e.target.value.trim()); invalidate() }} autoComplete="off" spellCheck={false} />
            <Button variant="outline" aria-label="複製管理密鑰" disabled={!validWidgetSecret(admin) || busy} onClick={() => void copy(admin, '管理密鑰')}><Copy />複製</Button></div>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="widget-secret">小工具密鑰</Label>
          <div className="flex gap-2"><Input id="widget-secret" type="password" value={secret} disabled={busy} onChange={e => { setSecret(e.target.value.trim()); invalidate() }} autoComplete="off" spellCheck={false} />
            <Button variant="outline" aria-label="複製小工具密鑰" disabled={!validWidgetSecret(secret) || busy} onClick={() => void copy(secret, '小工具密鑰')}><Copy />複製</Button></div>
        </div>
        {((admin && !validWidgetSecret(admin)) || (secret && !validWidgetSecret(secret))) && <p role="alert" className="text-sm text-bad">請輸入設定頁產生的完整 64 位密鑰。</p>}
        {admin && admin === secret && <p role="alert" className="text-sm text-bad">管理密鑰與小工具密鑰必須不同。</p>}
        <p className="text-xs text-mute">請把兩組密鑰存到密碼管理器。離開此頁或重新整理後會清除畫面上的密鑰，程式不會永久保存在瀏覽器。</p>
      </Section>
      <Section title="3. 首次安裝・Google">
        <details className="grid gap-3" open={!ready || undefined}>
          <summary className="cursor-pointer text-sm font-medium">Google Apps Script 設定步驟（已安裝可略過）</summary>
          <div className="mt-3 grid gap-3">
            <p className="text-sm">開啟 Apps Script，用同一個 Google 帳號建立私人專案，將下方程式碼貼到編輯器。</p>
            <Button variant="outline" asChild><a href="https://script.google.com/" target="_blank" rel="noreferrer"><ExternalLink />開啟 Google Apps Script</a></Button>
            <Button onClick={() => void copy(driveSource, 'Google 程式碼')}><Copy />複製 Google 程式碼</Button>
            <p className="text-sm">儲存後，左側齒輪 → 專案設定 → 指令碼屬性，新增一筆屬性。名稱輸入 <code className="rounded bg-soft px-1">{CONFIG_PROPERTY}</code>，值貼上下方複製的設定。</p>
            <Button variant="outline" disabled={!configured || busy} onClick={() => void copy(widgetConfig(fileId, tripId, admin, secret), 'Google 設定')}><Copy />複製 Google 設定</Button>
            <p className="text-sm">右上角「部署」→「新增部署作業」，類型選網頁應用程式、執行身分選我、存取權限選任何人。完成授權後，複製結尾為 /exec 的網址。</p>
            <p className="tone-warn rounded-md p-3 text-xs leading-relaxed">Google 會要求 Drive 讀取權限，可能涵蓋其他檔案。本程式只讀取指定的同步檔案。部署網址及密鑰請勿公開，不需要公開分享 Drive 檔案。舊版本請更新程式及設定，並重新部署新版本。</p>
          </div>
        </details>
      </Section>
      <Section title="4. 測試連線與切換旅程">
        <Label htmlFor="widget-url">Apps Script 部署網址（結尾 /exec）</Label>
        <Input id="widget-url" type="url" value={url} placeholder="https://script.google.com/macros/s/…/exec" spellCheck={false} autoCapitalize="off" disabled={busy} onChange={e => { setUrl(e.target.value.trim()); invalidate() }} />
        {url && !validWidgetUrl(url) && <p className="text-sm text-bad">請貼上 Google Apps Script 的正式部署網址。</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="outline" disabled={!ready || busy} onClick={() => void run('status')}><RefreshCw />測試管理連線</Button>
          <Button disabled={!ready || !tripId || busy || status === 'syncing'} onClick={() => void run('select')}><Smartphone />套用所選旅程</Button>
          <Button variant="outline" disabled={!validWidgetUrl(url) || !validWidgetSecret(secret) || busy} onClick={() => void run('phone')}>測試小工具讀取</Button>
        </div>
        {busy && <p role="status" className="text-sm text-mute">正在連線，請稍候…</p>}
        {result && <p role={result.error ? 'alert' : 'status'} className={`rounded-md p-3 text-sm ${result.error ? 'tone-bad' : 'bg-soft'}`}>{result.text}</p>}
        {current && <div className="rounded-md bg-soft p-3 text-sm">
          <p className="flex items-center gap-2"><Check className="size-4 text-ok" />伺服器目前顯示的旅程</p>
          <p className="mt-1 font-medium">{current.name}・{current.stopCount} 站</p>
          <p className="mt-1 text-xs text-mute">雲端旅程修改時間・{new Date(current.updated).toLocaleString('zh-TW')}</p>
        </div>}
        <p className="text-xs text-mute">以後只需要部署網址和管理密鑰即可切換旅程。請先同步所選旅程；小工具會依 iOS 排程刷新，無法保證立即更新。</p>
      </Section>
      <Section title="5. 首次安裝・iPhone">
        <p className="text-sm">安裝 Scriptable。在 App 新增腳本，貼上程式碼並命名為たびログ。</p>
        <Button variant="outline" asChild><a href="https://apps.apple.com/jp/app/scriptable/id1405459188" target="_blank" rel="noreferrer"><ExternalLink />取得 Scriptable</a></Button>
        <Button onClick={() => void copy(phoneSource, 'iPhone 程式碼')}><Copy />複製 iPhone 程式碼</Button>
        <p className="text-sm">執行腳本，選「設定 Google Drive」，貼上手機設定，按「儲存並使用雲端旅程」。</p>
        <Button variant="outline" disabled={!validWidgetUrl(url) || !validWidgetSecret(secret) || busy} onClick={() => void copy(phoneConfig(url, secret), '手機設定')}><Copy />複製手機設定</Button>
        <p className="text-sm">長按 iPhone 主畫面 → 編輯 → 加入小工具 → Scriptable，建議選擇中型。長按小工具編輯並選取たびログ腳本。</p>
      </Section>
      </>}
    </div>
  </>
}
