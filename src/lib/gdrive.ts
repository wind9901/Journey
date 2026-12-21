/* Google Drive：用 Google Identity Services 取得 token（drive.file 權限：只能存取本 app 建立的檔案），
   資料存成雲端硬碟裡的一個 JSON 檔。 */
/* eslint-disable @typescript-eslint/no-explicit-any */

const SCOPE = 'https://www.googleapis.com/auth/drive.file'
export const FILE_NAME = '行程手帖 trip-notes.json'
const LS_CLIENT = 'trip-notes-gclient'
const LS_TOKEN = 'trip-notes-gtoken'
const LS_FILE = 'trip-notes-gfile'

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string | null) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch { /* ignore */ } },
}

export const envClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? ''
export const getClientId = () => ls.get(LS_CLIENT) || envClientId
export const setClientId = (v: string) => ls.set(LS_CLIENT, v.trim() || null)
export const getFileId = () => ls.get(LS_FILE)

export class AuthError extends Error {}

let gisPromise: Promise<any> | null = null
function loadGis(): Promise<any> {
  if (gisPromise) return gisPromise
  gisPromise = new Promise((res, rej) => {
    const w = window as any
    if (w.google?.accounts?.oauth2) return res(w.google)
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => (w.google?.accounts?.oauth2 ? res(w.google) : rej(new Error('Google 登入元件載入失敗')))
    s.onerror = () => { gisPromise = null; rej(new Error('無法連到 Google（這個環境可能不允許）')) }
    document.head.appendChild(s)
  })
  return gisPromise
}

interface Tok { token: string; exp: number }
function savedToken(): Tok | null {
  try { const t = JSON.parse(ls.get(LS_TOKEN) ?? 'null') as Tok | null; return t && t.exp > Date.now() + 60_000 ? t : null } catch { return null }
}
export const hasValidToken = () => !!savedToken()
export const currentToken = () => savedToken()?.token ?? null
export const wasConnected = () => !!ls.get(LS_FILE)

/** 要在使用者點擊時呼叫（會開 Google 登入視窗） */
export async function signIn(): Promise<string> {
  const cid = getClientId()
  if (!cid) throw new Error('還沒設定 Google 用戶端 ID')
  const g = await loadGis()
  return new Promise((res, rej) => {
    const client = g.accounts.oauth2.initTokenClient({
      client_id: cid, scope: SCOPE,
      callback: (r: any) => {
        if (r.error) return rej(new Error(r.error_description || r.error))
        ls.set(LS_TOKEN, JSON.stringify({ token: r.access_token, exp: Date.now() + (r.expires_in ?? 3600) * 1000 }))
        res(r.access_token)
      },
      error_callback: (e: any) => rej(new Error(e?.type === 'popup_closed' ? '登入視窗已關閉' : e?.type === 'popup_failed_to_open' ? '登入視窗被瀏覽器擋住了' : '登入失敗')),
    })
    client.requestAccessToken({ prompt: '' })
  })
}

export function signOut() {
  const t = savedToken()
  ls.set(LS_TOKEN, null); ls.set(LS_FILE, null)
  try { if (t) (window as any).google?.accounts?.oauth2?.revoke(t.token, () => {}) } catch { /* ignore */ }
}

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const t = savedToken()
  if (!t) throw new AuthError('需要重新登入 Google')
  const r = await fetch(path, { cache: 'no-store', ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${t.token}` } })
  if (r.status === 401) { if (currentToken() === t.token) ls.set(LS_TOKEN, null); throw new AuthError('Google 授權已過期，請重新連線') }
  if (!r.ok) throw new Error(`Google Drive 錯誤（${r.status}）`)
  return r
}

async function findFile(): Promise<{ id: string; version: string } | null> {
  const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`)
  const r = await api(`https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=nextPageToken,incompleteSearch,files(id,version)`)
  const { files, incompleteSearch, nextPageToken } = await r.json()
  if (incompleteSearch || nextPageToken || !Array.isArray(files) || files.length > 1)
    throw new Error('無法確認唯一的 Drive 同步檔，請檢查是否有同名檔案。')
  const file = files[0]
  if (file && (!file.id || !file.version)) throw new Error('無法確認 Drive 檔案版本')
  if (getFileId() && getFileId() !== file?.id) throw new Error('Drive 同步檔已變更或移除，請確認帳號與檔案後重新連線。')
  return file ?? null
}

export class DriveChanged extends Error {}

export async function download(token: string) {
  const file = await findFile()
  if (!file) return { file, data: null }
  const { id } = file
  const r = await api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`)
  const data = JSON.parse(await r.text())
  if (!data || data.app !== 'trip-notes' || data.v !== 2 || !Array.isArray(data.trips) ||
      !data.deleted || typeof data.deleted !== 'object' || Array.isArray(data.deleted) ||
      !Object.values(data.deleted).every(v => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0)) {
    throw new Error('雲端檔案格式不符，已停止同步並保留原檔。')
  }
  if (token === currentToken()) ls.set(LS_FILE, id)
  return { file, data: data as { trips: unknown[]; deleted: Record<string, number> } }
}

export async function upload(data: unknown, snapshot: Awaited<ReturnType<typeof findFile>>, token: string): Promise<string> {
  const body = JSON.stringify(data)
  const file = await findFile()
  if (file?.id !== snapshot?.id || file?.version !== snapshot?.version || token !== currentToken())
    throw new DriveChanged('同步期間雲端版本變更，請重試。')
  let id = file?.id
  if (id) {
    await api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body })
    return id
  }
  const boundary = 'tn' + Math.random().toString(36).slice(2)
  const meta = JSON.stringify({ name: FILE_NAME, mimeType: 'application/json', description: '行程手帖的旅程資料（自動同步）' })
  const multipart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`
  const r = await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: multipart,
  })
  id = (await r.json()).id as string
  if (token === currentToken()) ls.set(LS_FILE, id)
  return id
}

export const fileUrl = () => { const id = getFileId(); return id ? `https://drive.google.com/file/d/${id}/view` : '' }

/* ---------- 從雲端硬碟選檔（Google Picker） ----------
   drive.file 權限只能讀 app 自己建立的檔案；用 Picker 讓使用者親手選檔，該檔就會開放給這個 app 讀取。
   可選 Gemini「匯出至文件」產生的 Google 文件，或 .json／.txt 檔。 */
let pickerLoad: Promise<any> | null = null
function loadPicker(): Promise<any> {
  if (pickerLoad) return pickerLoad
  pickerLoad = new Promise((res, rej) => {
    const w = window as any
    const done = () => w.gapi.load('picker', { callback: () => res(w.google.picker), onerror: () => rej(new Error('picker')) })
    if (w.gapi?.load) return done()
    const s = document.createElement('script')
    s.src = 'https://apis.google.com/js/api.js'; s.async = true
    s.onload = done
    s.onerror = () => { pickerLoad = null; rej(new Error('無法載入 Google 檔案選擇器')) }
    document.head.appendChild(s)
  })
  return pickerLoad
}

export interface PickedFile { id: string; name: string; mimeType: string }

/** 開啟雲端硬碟檔案選擇器（要在使用者點擊時呼叫） */
export async function pickDriveFile(apiKey: string): Promise<PickedFile | null> {
  const cid = getClientId()
  if (!cid) throw new Error('還沒設定 Google 用戶端 ID（右上角雲朵按鈕）')
  const token = currentToken() ?? await signIn()
  const picker = await loadPicker()
  const appId = cid.split('-')[0] // 用戶端 ID 開頭的數字就是專案編號
  return new Promise(resolve => {
    const view = new picker.DocsView(picker.ViewId.DOCS)
      .setMimeTypes('application/vnd.google-apps.document,application/json,text/plain,text/markdown')
      .setMode(picker.DocsViewMode.LIST)
      .setOwnedByMe(true)
    const p = new picker.PickerBuilder()
      .setAppId(appId).setOAuthToken(token).setDeveloperKey(apiKey)
      .setLocale('zh-TW').setTitle('選擇 Gemini 產生的行程')
      .addView(view)
      .setCallback((data: any) => {
        const a = data[picker.Response.ACTION]
        if (a === picker.Action.PICKED) {
          const d = data[picker.Response.DOCUMENTS]?.[0]
          resolve(d ? { id: d[picker.Document.ID], name: d[picker.Document.NAME], mimeType: d[picker.Document.MIME_TYPE] } : null)
        } else if (a === picker.Action.CANCEL) resolve(null)
      })
      .build()
    p.setVisible(true)
  })
}

/** 讀出選到的檔案文字內容（Google 文件會轉成純文字） */
export async function readDriveFile(f: PickedFile): Promise<string> {
  const url = f.mimeType === 'application/vnd.google-apps.document'
    ? `https://www.googleapis.com/drive/v3/files/${f.id}/export?mimeType=text/plain`
    : `https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`
  const r = await api(url)
  return await r.text()
}
