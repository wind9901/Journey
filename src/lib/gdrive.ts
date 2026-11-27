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
  const r = await fetch(path, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${t.token}` } })
  if (r.status === 401 || r.status === 403) { ls.set(LS_TOKEN, null); throw new AuthError('Google 授權已過期，請重新連線') }
  if (!r.ok) throw new Error(`Google Drive 錯誤（${r.status}）`)
  return r
}

async function findFile(): Promise<string | null> {
  const cached = getFileId()
  if (cached) {
    try {
      const r = await api(`https://www.googleapis.com/drive/v3/files/${cached}?fields=id,trashed`)
      const j = await r.json(); if (!j.trashed) return cached
    } catch (e) { if (e instanceof AuthError) throw e }
  }
  const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`)
  const r = await api(`https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&orderBy=modifiedTime desc&fields=files(id)`)
  const id = (await r.json()).files?.[0]?.id ?? null
  if (id) ls.set(LS_FILE, id)
  return id
}

export async function download(): Promise<unknown | null> {
  const id = await findFile()
  if (!id) return null
  const r = await api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`)
  try { return JSON.parse(await r.text()) } catch { return null }
}

export async function upload(data: unknown): Promise<string> {
  const body = JSON.stringify(data)
  let id = await findFile()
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
  ls.set(LS_FILE, id)
  return id
}

export const fileUrl = () => { const id = getFileId(); return id ? `https://drive.google.com/file/d/${id}/view` : '' }
