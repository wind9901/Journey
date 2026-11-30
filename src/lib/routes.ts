/* 交通時間：用 Google Maps JS 的 Routes Library（Route.computeRoutes）估算開車與大眾運輸的移動時間。
   - 一般快取 12 小時；出發前 40 分鐘內每 10 分鐘重新估算（保證開始前 30 分鐘至少更新一次）
   - 開車用即時／預測路況（TRAFFIC_AWARE），與無路況時間比較判斷壅塞
   - 後續項目依預估抵達時間往後順延（只延後、不提前） */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from 'react'
import type { Mode, Place, Trip } from './types'
import { dayDate, rows, type Row } from './derive'
import { hasGoogleKey, loadMaps } from './gmaps'

export interface Eta { durMin: number; staticMin?: number; distKm?: number; fetchedAt: number }
const PREFIX = 'trip-notes-eta:'
const mem = new Map<string, Promise<Eta | null>>()
export let routesError = ''

const keyOf = (a: Place, b: Place, mode: Mode, dep: Date) =>
  `${a.lat.toFixed(4)},${a.lon.toFixed(4)}>${b.lat.toFixed(4)},${b.lon.toFixed(4)}:${mode}:${Math.round(dep.getTime() / 600000)}`

function ttl(dep: Date) {
  const until = dep.getTime() - Date.now()
  return until < 40 * 60000 ? 10 * 60000 : 12 * 3600000
}
function cached(k: string, dep: Date): Eta | null {
  try { const c = JSON.parse(localStorage.getItem(PREFIX + k) ?? 'null') as Eta | null; return c && Date.now() - c.fetchedAt < ttl(dep) ? c : null } catch { return null }
}

export function fetchEta(a: Place, b: Place, mode: Mode, dep: Date): Promise<Eta | null> {
  if (!hasGoogleKey) return Promise.resolve(null)
  const k = keyOf(a, b, mode, dep)
  const c = cached(k, dep); if (c) return Promise.resolve(c)
  if (mem.has(k)) return mem.get(k)!
  const p = (async () => {
    const maps = await loadMaps()
    const { Route } = await maps.importLibrary('routes')
    const req: any = {
      origin: { lat: a.lat, lng: a.lon }, destination: { lat: b.lat, lng: b.lon },
      travelMode: mode === 'car' ? 'DRIVING' : 'TRANSIT',
      fields: ['durationMillis', 'staticDurationMillis', 'distanceMeters'],
    }
    if (dep.getTime() > Date.now() + 60000) req.departureTime = dep
    if (mode === 'car') req.routingPreference = 'TRAFFIC_AWARE'
    const { routes } = await Route.computeRoutes(req)
    const r = routes?.[0]
    if (!r?.durationMillis) return null
    const eta: Eta = {
      durMin: Math.round(r.durationMillis / 60000),
      staticMin: r.staticDurationMillis ? Math.round(r.staticDurationMillis / 60000) : undefined,
      distKm: r.distanceMeters ? Math.round(r.distanceMeters / 100) / 10 : undefined,
      fetchedAt: Date.now(),
    }
    try { localStorage.setItem(PREFIX + k, JSON.stringify(eta)) } catch { /* ignore */ }
    routesError = ''
    return eta
  })().catch((e: unknown) => {
    const msg = String((e as { message?: string })?.message ?? e)
    console.warn('[行程手帖] 交通時間估算失敗：', msg)
    routesError = /PERMISSION_DENIED|not been used|disabled|not authorized|ApiTargetBlocked/i.test(msg)
      ? '金鑰沒有 Routes API 的權限：請在 Google Cloud 啟用 Routes API，並在金鑰的 API 限制加勾它' : ''
    return null
  }).finally(() => setTimeout(() => mem.delete(k), 1000))
  mem.set(k, p)
  return p
}

/* ---------- 時間工具 ---------- */
export const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0) }
export const fromMin = (n: number) => { const x = ((Math.round(n) % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}` }
export const durText = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} 小時${m % 60 ? ` ${m % 60} 分` : ''}` : `${m} 分`)
function at(start: string, day: number, t: string) {
  const d = dayDate(start, day); if (!d) return null
  const m = toMin(t); d.setHours(Math.floor(m / 60), m % 60, 0, 0); return d
}

export interface RowEst {
  car?: Eta; transit?: Eta
  mode: Mode
  estStart?: string // 被前面交通延後時的預估開始時間
  estArrive?: string // 交通：預估抵達
  alert?: string // 紅色提醒
  updatedAt?: number
}

/** 計算某一天的交通預估，並排程「出發前 30 分鐘」的重新估算 */
export function useDayEstimates(trip: Trip, day: number): { est: Record<string, RowEst>; error: string } {
  const dayRows = useMemo(() => rows(trip).filter(r => r.day === day), [trip, day])
  const [etas, setEtas] = useState<Record<string, { car?: Eta; transit?: Eta }>>({})
  const [tick, setTick] = useState(0)
  const [error, setError] = useState('')

  // 每分鐘檢查一次（讓出發前 40 分鐘內的項目會重新估算）
  useEffect(() => { const t = setInterval(() => setTick(x => x + 1), 60000); return () => clearInterval(t) }, [])

  const jobs = dayRows.filter(r => r.kind === 'transport' && !r.skipped && r.item?.from && r.item?.to)
  const sig = jobs.map(r => `${r.entry.id}@${r.time}`).join('|')

  useEffect(() => {
    if (!hasGoogleKey || !jobs.length) return
    let alive = true
    const now = Date.now()
    Promise.all(jobs.map(async r => {
      const a = trip.content.places[r.item!.from!], b = trip.content.places[r.item!.to!]
      const dep = at(trip.meta.startDate, day, r.time)
      if (!a || !b || !dep) return [r.entry.id, {}] as const
      if (dep.getTime() < now - 30 * 60000) return [r.entry.id, {}] as const // 已經出發很久，不再估算
      const [car, transit] = await Promise.all([fetchEta(a, b, 'car', dep), fetchEta(a, b, 'transit', dep)])
      return [r.entry.id, { car: car ?? undefined, transit: transit ?? undefined }] as const
    })).then(res => { if (alive) { setEtas(Object.fromEntries(res)); setError(routesError) } })
    return () => { alive = false }
  }, [sig, day, trip.meta.startDate, tick]) // eslint-disable-line

  const est = useMemo(() => schedule(dayRows, etas), [dayRows, etas])
  return { est, error }
}

function modeFor(r: Row): Mode { return r.opt?.mode ?? r.mode }

/** 停留時間的預設上限（分）：延誤時，用「計畫的間隔」和這個值較小者壓縮後面的空檔 */
const STAY: Record<string, number> = { hotel: 20, meal: 60, sight: 60, transport: 0 }


/** 依預估把當天時間往後順延：
 *  交通抵達時間＝開始＋（Google 預估，否則用方案的出發→抵達時間）
 *  其他項目停留時間＝min(到下一項的間隔, 住宿 20 分／用餐 60 分／景點 60 分)
 *  每一項的預估開始＝max(原本時間, 前一項預估結束) */
export function schedule(dayRows: Row[], etas: Record<string, { car?: Eta; transit?: Eta }>): Record<string, RowEst> {
  const out: Record<string, RowEst> = {}
  const active = dayRows.filter(r => !r.skipped)
  dayRows.forEach(r => { out[r.entry.id] = { mode: modeFor(r), ...(etas[r.entry.id] ?? {}) } })
  let prevEnd = -Infinity
  active.forEach((r, i) => {
    const o = out[r.entry.id]
    const planned = toMin(r.time)
    const start = Math.max(planned, prevEnd)
    if (start - planned >= 1) o.estStart = fromMin(start)
    const next = active[i + 1]
    if (r.kind !== 'transport') {
      const gap = next ? Math.max(0, toMin(next.time) - planned) : STAY[r.kind]
      prevEnd = start + Math.min(gap, STAY[r.kind])
      return
    }
    const e = o.mode === 'car' ? o.car : o.transit
    let dur: number | undefined
    if (e) { dur = e.durMin; o.updatedAt = e.fetchedAt }
    else if (r.opt?.arrive) {
      const from = r.opt.time ? toMin(r.opt.time) : planned
      dur = toMin(r.opt.arrive) - from; if (dur < 0) dur += 1440
    }
    if (dur == null) { prevEnd = start; return }
    const arrive = start + dur
    if (e || start !== planned) o.estArrive = fromMin(arrive)
    const alerts: string[] = []
    if (e && o.mode === 'car' && e.staticMin && e.durMin - e.staticMin >= Math.max(10, e.staticMin * 0.2)) alerts.push(`路況壅塞，比平常多 ${e.durMin - e.staticMin} 分`)
    const plannedArrive = r.opt?.arrive ? toMin(r.opt.arrive) : undefined
    if (e && plannedArrive != null && arrive - plannedArrive >= 15) alerts.push(`預估 ${fromMin(arrive)} 抵達，比計畫晚 ${arrive - plannedArrive} 分`)
    if (alerts.length) o.alert = alerts.join('・')
    prevEnd = arrive
  })
  return out
}
