import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { liveQuery } from 'dexie'
import { Archive, ChevronRight, Cloud, Download, FileUp, History, RotateCcw, Smartphone, Trash2, WifiOff } from 'lucide-react'
import { AppHeader } from '@/components/AppHeader'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Select } from '@/components/ui/input'
import { SyncDialog } from '@/components/SyncButton'
import { exportLibrary, parseBackup } from '@/lib/backup'
import { library, pendingCount, type Reason, type Revision } from '@/lib/library'
import { saveFile } from '@/lib/platform'
import { flush, useStore } from '@/lib/store'
import { useSync } from '@/lib/sync'
import { toast } from '@/lib/toast'
import type { Trip } from '@/lib/types'
import { cn } from '@/lib/utils'

const label: Record<Reason, string> = {
  manual: '手動保存', edit: '編輯前', import: '匯入前', reset: '重設前', sync: '同步前', conflict: '雲端副本', trash: '已刪除',
}
const stamp = (at: number) => new Date(at).toLocaleString('zh-TW', { dateStyle: 'medium', timeStyle: 'short', hour12: false })
const syncLabel = { off: '未連線', synced: '已同步', syncing: '同步中', pending: '等待同步', error: '同步失敗', 'needs-auth': '請重新連線' }

export function DataPage() {
  const state = useStore()
  const { trips, saving, writeError, memoryOnly, syncedAt } = state
  const { status, error } = useSync()
  const [sync, setSync] = useState(false)
  const [trash, setTrash] = useState(false)
  const [history, setHistory] = useState<Revision[]>([])
  const [loadError, setLoadError] = useState(false)
  const [copies, setCopies] = useState<Trip[]>([])
  const [params] = useSearchParams()
  const [selected, setSelected] = useState(params.get('trip') || '')
  const [busy, setBusy] = useState(false)
  const [offlineReady, setOfflineReady] = useState(false)
  const disabled = memoryOnly || writeError || saving || busy
  const shown = history.filter(r => (r.reason === 'trash') === trash && (!selected || r.id === selected))
  const choices = new Map([...history.map(r => r.trip), ...trips].map(t => [t.id, t.meta.name]))
  const pending = pendingCount(state, state.baseline)
  useEffect(() => {
    const sub = liveQuery(() => library.revisions.orderBy('at').reverse().toArray())
      .subscribe({ next: setHistory, error: () => setLoadError(true) })
    if (import.meta.env.PROD && 'serviceWorker' in navigator)
      void navigator.serviceWorker.ready.then(r => setOfflineReady(!!r.active)).catch(() => {})
    return () => sub.unsubscribe()
  }, [])

  async function download() {
    try {
      const result = await saveFile('tabilog-' + new Date().toISOString().slice(0, 10) + '.backup.json', exportLibrary(trips), 'application/json')
      if (result === 'saved') toast('已送出備份下載')
      else toast('未完成下載', 'bad')
    } catch (e) { toast((e as Error).message, 'bad') }
  }
  async function downloadLegacy() {
    try {
      const raw = localStorage.getItem('trip-notes')
      if (!raw || await saveFile('trip-notes-original.json', raw, 'application/json') !== 'saved') throw Error()
      toast('已送出原始資料下載')
    } catch { toast('無法取得舊版原始資料', 'bad') }
  }
  async function restore() {
    setBusy(true)
    try {
      state.restore(copies)
      await flush()
      toast('已還原 ' + copies.length + ' 趟旅程，請回首頁查看')
    } catch (e) { toast((e as Error).message, 'bad') }
    finally { setBusy(false); setCopies([]) }
  }
  async function snapshot(trip: Trip) {
    setBusy(true)
    try { await library.snapshot(trip, 'manual'); toast('已在本機保存版本') }
    catch { toast('保存失敗，請檢查可用空間', 'bad') }
    finally { setBusy(false) }
  }
  const current = trips.find(t => t.id === selected)
  return <>
    <AppHeader title="資料管理" />
    <div className="mx-auto grid max-w-5xl items-start gap-6 px-4 py-6 sm:px-6 sm:py-10 md:grid-cols-[2fr_3fr]">
      <div className="grid gap-5">
        <section className="paper-panel">
          <p className="eyebrow">旅行手帖</p>
          <h2 className="mt-2 font-serif text-2xl font-bold">{trips.length} 趟旅程</h2>
          <p role="status" className="mb-4 mt-1 text-sm text-mute">{memoryOnly || writeError ? '修改未儲存' : saving ? '儲存中…' : '已儲存於此裝置'}</p>
          <Button className="w-full" disabled={!trips.length} onClick={download}><Download />備份全部旅程</Button>
          {memoryOnly && <Button className="mt-2 w-full" variant="outline" onClick={downloadLegacy}>下載舊版原始資料</Button>}
          <label className={cn('relative mt-2 flex h-11 items-center justify-center gap-2 rounded-md border border-line text-sm focus-within:ring-2 focus-within:ring-primary', disabled ? 'opacity-50' : 'hover:bg-soft')}>
            <FileUp className="size-4" />從備份還原
            <input className="absolute inset-0 w-full cursor-pointer opacity-0" type="file" accept=".json,application/json" disabled={disabled}
              onChange={async e => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                try { setCopies(parseBackup(await file.text())) }
                catch { toast('無法讀取備份，請選擇有效的旅程備份 JSON', 'bad') }
              }} />
          </label>
          <p className="mt-3 text-xs leading-relaxed text-mute">備份包含所有現有旅程與編輯內容。版本紀錄和回收桶只留在這台裝置，清除網站資料後會消失。</p>
        </section>
        <div className="divide-y divide-line rounded-xl border border-line bg-card">
          <button className="data-row" onClick={() => setSync(true)}>
            <Cloud /><span>Google Drive · {syncLabel[status]}
              <small>{status === 'off' ? '設定跨裝置同步' : error || (pending ? pending + ' 筆變更待同步' : syncedAt ? stamp(syncedAt) : '檢查連線')}</small>
            </span><ChevronRight />
          </button>
          <div className="data-row"><WifiOff /><span>離線使用<small>{offlineReady ? '已快取程式，可離線開啟本機旅程' : '尚未確認離線快取'}</small></span></div>
          <Link to="/widget" className="data-row"><Smartphone /><span>iPhone 小工具<small>設定 Scriptable 與顯示旅程</small></span><ChevronRight /></Link>
        </div>
      </div>
      <section className="paper-panel">
        <div className="flex gap-5 border-b border-line">
          {[false, true].map(bin => <button key={String(bin)} aria-pressed={trash === bin} onClick={() => { setTrash(bin); setSelected('') }}
            className={cn('flex items-center gap-2 border-b-2 pb-3 pt-1 font-serif font-bold', trash === bin ? 'border-accent text-accent' : 'border-transparent text-mute')}>
            {bin ? <Trash2 className="size-4" /> : <History className="size-4" />}{bin ? '回收桶' : '版本紀錄'}
          </button>)}
        </div>
        <p className="my-4 text-sm leading-relaxed text-mute">{trash ? '刪除後保留 30 天。還原會在首頁新增一份副本。' : '每趟保留最近 20 個版本。可選擇旅程手動保存，還原時會建立副本。'}</p>
        {!trash && <div className="mb-4 flex gap-2">
          <Select aria-label="篩選旅程" value={selected} onChange={e => setSelected(e.target.value)}>
            <option value="">全部旅程</option>
            {[...choices].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </Select>
          {current && <Button variant="outline" disabled={disabled} onClick={() => snapshot(current)}><Archive />保存版本</Button>}
        </div>}
        {!shown.length && <div className="grid justify-items-center gap-3 py-12 text-sm text-mute">
          {trash ? <Trash2 /> : <History />}{loadError ? '無法讀取版本' : trash ? '回收桶是空的' : '編輯旅程後，這裡會留下先前的版本'}
        </div>}
        <ul className="divide-y divide-line">{shown.map(r => <li key={r.key} className="flex items-center gap-3 py-4">
          <div className="flex-1"><p className="truncate font-medium">{r.trip.meta.name}</p>
            <p className="mt-1 text-xs text-mute">{label[r.reason]} · {stamp(r.at)}</p></div>
          <Button variant="outline" disabled={disabled} onClick={() => setCopies([r.trip])}><RotateCcw />還原</Button>
        </li>)}</ul>
      </section>
    </div>
    <SyncDialog open={sync} onOpenChange={setSync} />
    <Dialog open={!!copies.length} onOpenChange={open => { if (!open && !busy) setCopies([]) }}>
      <DialogContent title={'還原 ' + copies.length + ' 趟旅程？'} description="將新增副本並保留現有旅程。若已連線 Google Drive，副本也會同步。">
        <ul className="max-h-60 divide-y divide-line overflow-auto">{copies.map(t => <li key={t.id} className="break-words py-2">{t.meta.name} <span className="text-sm text-mute">{t.meta.startDate} · {t.plan.length} 項</span></li>)}</ul>
        <div className="flex justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={() => setCopies([])}>取消</Button>
          <Button disabled={disabled} onClick={restore}>還原為副本</Button>
        </div>
      </DialogContent>
    </Dialog>
  </>
}
