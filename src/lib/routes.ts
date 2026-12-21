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

export type Travel = Mode | 'walk'
const keyOf = (a: Place, b: Place, mode: Travel, dep: Date) =>
  `${a.lat.toFixed(4)},${a.lon.toFixed(4)}>${b.lat.toFixed(4)},${b.lon.toFixed(4)}:${mode}:${Math.round(dep.getTime() / 600000)}`

function ttl(dep: Date) {
  const until = dep.getTime() - Date.now()
  return until < 40 * 60000 ? 10 * 60000 : 12 * 3600000
}
function cached(k: string, dep: Date): Eta | null {
  try { const c = JSON.parse(localStorage.getItem(PREFIX + k) ?? 'null') as Eta | null; return c && Date.now() - c.fetchedAt < ttl(dep) ? c : null } catch { return null }
}

export function fetchEta(a: Place, b: Place, mode: Travel, dep: Date): Promise<Eta | null> {
  if (!hasGoogleKey) return Promise.resolve(null)
  const k = keyOf(a, b, mode, dep)
  const c = cached(k, dep); if (c) return Promise.resolve(c)
  if (navigator.onLine === false) return Promise.resolve(null)
  if (mem.has(k)) return mem.get(k)!
  const p = (async () => {
    const maps = await loadMaps()
    const { Route } = await maps.importLibrary('routes')
    const req: any = {
      origin: { lat: a.lat, lng: a.lon }, destination: { lat: b.lat, lng: b.lon },
      travelMode: mode === 'car' ? 'DRIVING' : mode === 'walk' ? 'WALKING' : 'TRANSIT',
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
    console.warn('[たびログ] 交通時間估算失敗：', msg)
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
  estEnd?: string // 停留結束
  miss?: number // 大眾運輸：預估趕不上的分鐘數
  needBy?: string // 必須到達車站的時間
  ready?: string // 預估最早能到車站的時間
  alert?: string // 紅色提醒
  updatedAt?: number
}

export interface Leg {
  fromId: string; toId: string; a: Place; b: Place; km: number
  travel: Travel; min: number; google: boolean; dep?: string
}
export const STAY: Record<string, number> = { hotel: 20, meal: 60, sight: 60, transport: 0 }
export const stayOf = (r: Row, nextPlanned?: number) =>
  r.entry.stay ?? (nextPlanned != null ? Math.min(Math.max(0, nextPlanned - toMin(r.time)), STAY[r.kind]) : STAY[r.kind])

function endPlace(trip: Trip, r: Row): Place | undefined { return r.kind === 'transport' && r.item?.to ? trip.content.places[r.item.to] : r.place }
function startPlace(trip: Trip, r: Row): Place | undefined { return r.kind === 'transport' && r.item?.from ? trip.content.places[r.item.from] : r.place }
function hav(a: Place, b: Place) {
  const t = Math.PI / 180, dLat = (b.lat - a.lat) * t, dLon = (b.lon - a.lon) * t
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}
/** 沒有 Google 時的粗估 */
function roughMin(km: number, travel: Travel) {
  if (travel === 'walk') return Math.round((km * 1.25) / 4.5 * 60)
  if (travel === 'car') return Math.round((km * 1.3) / 40 * 60) + 3
  return Math.round((km * 1.3) / 22 * 60) + 10
}

/** 當天相鄰兩個停留點之間的移動（前一項是交通就從它的終點算；兩點太近就不算） */
export function dayLegs(trip: Trip, dayRows: Row[]): Omit<Leg, 'min' | 'google'>[] {
  const act = dayRows.filter(r => !r.skipped)
  const out: Omit<Leg, 'min' | 'google'>[] = []
  for (let i = 1; i < act.length; i++) {
    const p = act[i - 1], q = act[i]
    if (q.kind === 'transport' && !q.item?.from) continue
    const a = endPlace(trip, p), b = startPlace(trip, q)
    if (!a || !b) continue
    const d = hav(a, b)
    if (d < 0.25) continue
    const mode = q.mode
    const travel: Travel = d <= 1.2 ? 'walk' : mode
    out.push({ fromId: p.entry.id, toId: q.entry.id, a, b, km: Math.round(d * 10) / 10, travel })
  }
  return out
}

/** 計算某一天的交通預估，並排程「出發前 30 分鐘」的重新估算 */
export function useDayEstimates(trip: Trip, day: number): { est: Record<string, RowEst>; legs: Record<string, Leg>; error: string } {
  const dayRows = useMemo(() => rows(trip).filter(r => r.day === day), [trip, day])
  const [etas, setEtas] = useState<Record<string, { car?: Eta; transit?: Eta }>>({})
  const [legEtas, setLegEtas] = useState<Record<string, Eta | null>>({})
  const [tick, setTick] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => { const t = setInterval(() => setTick(x => x + 1), 60000); return () => clearInterval(t) }, [])

  const jobs = dayRows.filter(r => r.kind === 'transport' && !r.skipped && !r.entry.fixed && r.item?.from && r.item?.to)
  const legDefs = useMemo(() => dayLegs(trip, dayRows), [trip, dayRows])
  const sig = jobs.map(r => `${r.entry.id}@${r.time}`).join('|')
  const legSig = legDefs.map(l => `${l.fromId}>${l.toId}:${l.travel}`).join('|')

  useEffect(() => {
    if (!hasGoogleKey || !jobs.length) return
    let alive = true
    const now = Date.now()
    Promise.all(jobs.map(async r => {
      const a = trip.content.places[r.item!.from!], b = trip.content.places[r.item!.to!]
      const dep = at(trip.meta.startDate, day, r.time)
      if (!a || !b || !dep) return [r.entry.id, {}] as const
      if (dep.getTime() < now - 30 * 60000) return [r.entry.id, {}] as const
      const [car, transit] = await Promise.all([fetchEta(a, b, 'car', dep), fetchEta(a, b, 'transit', dep)])
      return [r.entry.id, { car: car ?? undefined, transit: transit ?? undefined }] as const
    })).then(res => { if (alive) { setEtas(Object.fromEntries(res)); setError(routesError) } })
    return () => { alive = false }
  }, [sig, day, trip.meta.startDate, tick]) // eslint-disable-line

  useEffect(() => {
    if (!hasGoogleKey || !legDefs.length) { setLegEtas({}); return }
    let alive = true
    const now = Date.now()
    Promise.all(legDefs.map(async l => {
      const prev = dayRows.find(r => r.entry.id === l.fromId)!
      const dep = at(trip.meta.startDate, day, fromMin(toMin(prev.time) + stayOf(prev)))
      if (!dep || dep.getTime() < now - 30 * 60000) return [l.toId, null] as const
      return [l.toId, await fetchEta(l.a, l.b, l.travel, dep)] as const
    })).then(res => { if (alive) { setLegEtas(Object.fromEntries(res)); if (routesError) setError(routesError) } })
    return () => { alive = false }
  }, [legSig, day, trip.meta.startDate, tick]) // eslint-disable-line

  const legs = useMemo(() => {
    const out: Record<string, Leg> = {}
    legDefs.forEach(l => { const e = legEtas[l.toId]; out[l.toId] = { ...l, min: e ? e.durMin : roughMin(l.km, l.travel), google: !!e } })
    return out
  }, [legDefs, legEtas])
  const est = useMemo(() => schedule(dayRows, etas, legs), [dayRows, etas, legs])
  return { est, legs, error }
}

function modeFor(r: Row): Mode { return r.entry.fixed ? 'transit' : r.opt?.mode ?? r.mode }

export function stopsCascade(r: Row): boolean {
  return !!r.entry.fixed || !!r.entry.confirmed || (r.kind === 'transport' && modeFor(r) === 'transit' && !r.skipped)
}

/** 依預估把當天時間往後順延：
 *  每一項的預估開始＝max(原本時間, 前一項預估結束＋移動時間)
 *  交通抵達＝開始＋（Google 預估，否則方案的出發→抵達）
 *  停留時間＝自訂，否則 min(到下一項的間隔, 住宿 20／用餐 60／景點 60 分) */
export function schedule(dayRows: Row[], etas: Record<string, { car?: Eta; transit?: Eta }>, legs: Record<string, Leg> = {}): Record<string, RowEst> {
  const out: Record<string, RowEst> = {}
  const active = dayRows.filter(r => !r.skipped)
  dayRows.forEach(r => { out[r.entry.id] = { mode: modeFor(r), ...(etas[r.entry.id] ?? {}) } })
  let prevEnd = -Infinity
  active.forEach((r, i) => {
    const o = out[r.entry.id]
    const planned = toMin(r.time)
    const leg = legs[r.entry.id]
    const ready = prevEnd + (leg?.min ?? 0)
    const fixed = r.kind === 'transport' && o.mode === 'transit'
    // 大眾運輸以時刻為準：不往後延；趕不上就提醒
    const start = fixed ? planned : Math.max(planned, ready)
    if (start - planned >= 1) o.estStart = fromMin(start)
    if (fixed && isFinite(ready)) o.ready = fromMin(ready)
    if (fixed && ready - planned >= 1) { o.miss = Math.round(ready - planned); o.needBy = fromMin(planned) }
    const next = active[i + 1]
    if (r.kind !== 'transport') {
      const stay = stayOf(r, next ? toMin(next.time) : undefined)
      o.estEnd = fromMin(start + stay)
      prevEnd = start + stay
      return
    }
    if (r.entry.fixed) {
      let arrive = toMin(r.entry.fixed.arr); if (arrive < start) arrive += 1440
      o.estArrive = r.entry.fixed.arr
      if (o.miss) o.alert = `趕不上 ${r.time} 的班次（預估 ${fromMin(ready)} 才到${r.entry.fixed.fromStop ?? '車站'}）`
      prevEnd = arrive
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
    if (o.miss) alerts.unshift(`趕不上 ${r.time} 的班次（預估 ${fromMin(ready)} 才到車站）`)
    if (alerts.length) o.alert = alerts.join('・')
    prevEnd = arrive
  })
  return out
}

/* ---------- 大眾運輸班次 ---------- */
export interface Departure { dep: string; arr: string; depAt: number; durMin: number; lines: string[]; transfers: number; fromStop?: string; toStop?: string }
const DPREFIX = 'trip-notes-dep:'
const toDate = (x: any): Date | null => {
  if (!x) return null
  if (x instanceof Date) return x
  if (typeof x === 'string' || typeof x === 'number') { const d = new Date(x); return isNaN(d.getTime()) ? null : d }
  if (typeof x.seconds === 'number' || typeof x.seconds === 'string') return new Date(Number(x.seconds) * 1000)
  if (typeof x.toDate === 'function') return x.toDate()
  return null
}
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
const txt = (x: any) => (typeof x === 'string' ? x : x?.text ?? '')
function parseTransit(r: any): Departure | null {
  const steps = (r?.legs ?? []).flatMap((l: any) => l?.steps ?? [])
  const tds = steps.map((s: any) => s?.transitDetails).filter(Boolean)
  if (!tds.length) return null
  const first = tds[0], last = tds[tds.length - 1]
  const dep = toDate(first.stopDetails?.departureTime ?? first.departureTime)
  const arr = toDate(last.stopDetails?.arrivalTime ?? last.arrivalTime)
  if (!dep || !arr) return null
  const lines = tds.map((td: any) => {
    const l = td.transitLine ?? {}
    const name = l.nameShort || l.name || ''
    const veh = txt(l.vehicle?.name)
    const trip = td.tripShortText ? ` ${td.tripShortText}` : ''
    return [veh && !name.includes(veh) ? veh : '', name + trip].filter(Boolean).join(' ').trim() || '大眾運輸'
  })
  return {
    dep: hhmm(dep), arr: hhmm(arr), depAt: dep.getTime(), durMin: Math.round((arr.getTime() - dep.getTime()) / 60000),
    lines, transfers: tds.length - 1,
    fromStop: first.stopDetails?.departureStop?.name ?? first.departureStop?.name,
    toStop: last.stopDetails?.arrivalStop?.name ?? last.arrivalStop?.name,
  }
}

/** 查計畫時間前後的班次（前 90 分到後 120 分），回傳依出發時間排序、去重的清單 */
const pendingDepartures = new Map<string, Promise<Departure[] | null>>()

export async function fetchDepartures(a: Place, b: Place, around: Date): Promise<Departure[] | null> {
  if (!hasGoogleKey) return null
  const k = `${DPREFIX}${a.lat.toFixed(4)},${a.lon.toFixed(4)}>${b.lat.toFixed(4)},${b.lon.toFixed(4)}@${Math.round(around.getTime() / 600000)}`
  try { const c = JSON.parse(localStorage.getItem(k) ?? 'null'); if (c && Date.now() - c.at < 12 * 3600000) return c.list } catch { /* ignore */ }
  if (navigator.onLine === false) return null
  const pending = pendingDepartures.get(k)
  if (pending) return pending
  const request = queryDepartures(a, b, around, k).finally(() => pendingDepartures.delete(k))
  pendingDepartures.set(k, request)
  return request
}

async function queryDepartures(a: Place, b: Place, around: Date, k: string) {
  const now = Date.now()
  const times = [-90, -45, 0, 45, 120].map(m => new Date(around.getTime() + m * 60000)).filter(d => d.getTime() > now)
  if (!times.length) return []
  const maps = await loadMaps()
  const { Route } = await maps.importLibrary('routes')
  const res = await Promise.allSettled(times.map(t => Route.computeRoutes({
    origin: { lat: a.lat, lng: a.lon }, destination: { lat: b.lat, lng: b.lon }, travelMode: 'TRANSIT',
    departureTime: t, computeAlternativeRoutes: true, fields: ['durationMillis', 'legs'],
  })))
  const errs = res.filter(x => x.status === 'rejected') as PromiseRejectedResult[]
  if (errs.length === res.length) throw errs[0].reason
  const map = new Map<string, Departure>()
  res.forEach(x => { if (x.status === 'fulfilled') (x.value?.routes ?? []).forEach((r: any) => { const d = parseTransit(r); if (d) map.set(`${d.dep}|${d.arr}`, d) }) })
  const list = [...map.values()].sort((p, q) => p.depAt - q.depAt)
  try { localStorage.setItem(k, JSON.stringify({ at: Date.now(), list })) } catch { /* ignore */ }
  return list
}

export function useDepartures(trip: Trip, r: Row, enabled: boolean) {
  const [state, setState] = useState<{ list: Departure[] | null; loading: boolean; error: string }>({ list: null, loading: false, error: '' })
  const a = r.item?.from ? trip.content.places[r.item.from] : undefined
  const b = r.item?.to ? trip.content.places[r.item.to] : undefined
  useEffect(() => {
    if (!enabled || !a || !b || !hasGoogleKey) return
    const when = at(trip.meta.startDate, r.day, r.entry.fixed?.dep ?? r.time)
    if (!when) return
    let alive = true
    setState(s => ({ ...s, loading: true, error: '' }))
    fetchDepartures(a, b, when).then(list => { if (alive) setState({ list, loading: false, error: list && !list.length ? '這個時段 Google 沒有提供班次（可能已過出發時間）' : '' }) })
      .catch(e => { if (alive) setState({ list: null, loading: false, error: /PERMISSION|not been used|disabled/i.test(String(e?.message)) ? '金鑰沒有 Routes API 的權限' : '查詢班次失敗' }) })
    return () => { alive = false }
  }, [enabled, a?.lat, a?.lon, b?.lat, b?.lon, r.day, r.time, trip.meta.startDate]) // eslint-disable-line
  return { ...state, available: !!a && !!b && hasGoogleKey }
}
