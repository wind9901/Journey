import driveSource from '../../widget/Drive.gs?raw'
import phoneSource from '../../widget/TabiLog.js?raw'

export { driveSource, phoneSource }
export const CONFIG_PROPERTY = 'WIDGET_CONFIG'

export function newWidgetSecret(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('')
}

export const validWidgetSecret = (value: string) => /^[a-f0-9]{64}$/.test(value)
export const validWidgetUrl = (value: string) => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(value)

export function widgetConfig(fileId: string, tripId: string, admin: string, secret: string): string {
  if (!fileId || !tripId || !validWidgetSecret(admin) || !validWidgetSecret(secret) || admin === secret)
    throw new Error('請先完成 Drive 同步、選擇旅程並產生兩組密鑰。')
  return JSON.stringify({ FILE_ID: fileId, TRIP_ID: tripId, ADMIN_SECRET: admin, SECRET: secret })
}

export function phoneConfig(url: string, secret: string): string {
  if (!validWidgetUrl(url) || !validWidgetSecret(secret)) throw new Error('請確認部署網址及小工具密鑰。')
  return JSON.stringify({ url, secret })
}

export interface WidgetStatus {
  id: string
  name: string
  updated: number
  stopCount: number
}

const ERRORS: Record<string, string> = {
  denied: '管理密鑰不正確，或伺服器仍使用舊版設定。',
  file: 'Drive 檔案不相符，請確認使用相同 Google 帳號及同步檔案。',
  removed: '旅程或同步檔案已移除，請選擇有效旅程並同步。',
  format: 'Drive 檔案格式異常，請確認備份檔。',
  busy: '伺服器忙碌，請稍後重試。',
  unavailable: '伺服器無法讀取同步資料，請確認 Apps Script 授權及檔案。',
}

export async function widgetRequest(url: string, admin: string, fileId: string, tripId?: string, signal?: AbortSignal): Promise<WidgetStatus> {
  if (!validWidgetUrl(url) || !validWidgetSecret(admin) || !fileId) throw new Error('請確認部署網址、管理密鑰與 Drive 同步檔案。')
  const response = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: tripId ? 'select' : 'status', secret: admin, fileId, ...(tripId ? { tripId } : {}) }),
    credentials: 'omit', redirect: 'follow', cache: 'no-store', referrerPolicy: 'no-referrer', signal,
  })
  if (!response.ok) throw new Error('連線失敗，請確認是否部署為任何人可存取的網頁應用程式。')
  let data
  try { data = await response.json() } catch { throw new Error('回應格式不正確，請確認網址與部署版本。') }
  if (!data || data.error) throw new Error(ERRORS[data?.error] || '伺服器回應異常，請檢查部署。')
  const t = data.trip
  if (data.ok !== true || !t || typeof t.id !== 'string' || typeof t.name !== 'string' ||
      !Number.isSafeInteger(t.updated) || !Number.isInteger(t.stopCount) || t.stopCount < 0 ||
      (tripId && t.id !== tripId)) throw new Error('伺服器回應異常，無法確認操作結果。')
  return t
}

export async function testPhoneConnection(url: string, secret: string, signal?: AbortSignal): Promise<string> {
  if (!validWidgetUrl(url) || !validWidgetSecret(secret)) throw new Error('請確認網址及小工具密鑰。')
  const response = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: secret,
    credentials: 'omit', redirect: 'follow', cache: 'no-store', referrerPolicy: 'no-referrer', signal,
  })
  if (!response.ok) throw new Error('無法讀取小工具資料。')
  let data
  try { data = await response.json() } catch { throw new Error('小工具回應格式不正確，請確認部署。') }
  if (data?.error === 'denied') throw new Error('小工具密鑰不正確。')
  if (!data || data.error) throw new Error(ERRORS[data?.error] || '小工具回應異常。')
  if (typeof data.name !== 'string' || typeof data.start !== 'string' || !Array.isArray(data.stops))
    throw new Error('小工具回應格式異常。')
  return data.name
}
