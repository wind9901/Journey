import type { Item, Kind, Mode, Option, Place, PlanEntry, Trip, TripContent } from './types'
import { uid } from './utils'

/* ---------- 日期與金額 ---------- */
const WD = '日一二三四五六'
export function dayDate(start: string, i: number): Date | null {
  const d = new Date(start + 'T00:00:00')
  if (isNaN(d.getTime())) return null
  d.setDate(d.getDate() + i)
  return d
}
export const fmtLong = (d: Date | null) => (d ? `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}（${WD[d.getDay()]}）` : '')
export const fmtShort = (d: Date | null) => (d ? `${d.getMonth() + 1}/${d.getDate()}` : '')
export const fmtWeek = (d: Date | null) => (d ? `週${WD[d.getDay()]}` : '')
export function dateRange(start: string, days: number) {
  const a = dayDate(start, 0), b = dayDate(start, Math.max(0, days - 1))
  if (!a) return `${days} 天`
  return `${fmtLong(a)} — ${fmtLong(b)}・${Math.max(0, days - 1)} 晚`
}
const SYM: Record<string, string> = { JPY: '¥', TWD: 'NT$', USD: '$', CNY: '¥', HKD: 'HK$', KRW: '₩', EUR: '€', GBP: '£' }
export function money(n: number, cur = 'JPY') {
  const s = SYM[cur] ?? cur + ' '
  return s + Math.round(n || 0).toLocaleString('en-US')
}

/* ---------- 方案規則 ---------- */
export const itemVisible = (it: Item, mode: Mode) => !it.modes || it.modes.includes(mode)
export const optionsFor = (it: Item, mode: Mode) => it.options.filter(o => !o.mode || o.mode === mode)
export const selKey = (it: Item, mode: Mode): Mode | 'any' => (it.options.some(o => o.mode) ? mode : 'any')
export const modeOf = (t: Trip, day: number): Mode => t.dayModes?.[day] ?? t.mode
export const allOptions = (it: Item, e: PlanEntry, mode: Mode) => [...optionsFor(it, mode), ...(e.extra ?? [])]
export function selectedOption(it: Item, e: PlanEntry, mode: Mode): Option | undefined {
  const opts = allOptions(it, e, mode)
  const id = e.sel[selKey(it, mode)]
  return opts.find(o => o.id === id) ?? opts[0]
}
export function resolveTime(e: PlanEntry, it: Item | undefined, o: Option | undefined, mode: Mode) {
  return e.time ?? o?.time ?? (mode === 'transit' ? it?.timeTransit : undefined) ?? it?.time ?? '12:00'
}
export function perPerson(o: Option | undefined, people: number) {
  if (!o?.cost) return 0
  return o.cost.per === 'group' ? o.cost.amount / Math.max(1, people) : o.cost.amount
}

export const actualPP = (e: PlanEntry, people: number) => e.actual == null ? undefined : e.actualPer === 'person' ? e.actual : e.actual / Math.max(1, people)

export function buildPlan(c: TripContent): PlanEntry[] {
  return c.items.map(it => ({ id: uid(), ref: it.id, day: it.day, skipped: !!it.optional, note: '', sel: {} }))
}

/* ---------- 列 ---------- */
export interface Row {
  entry: PlanEntry
  item?: Item
  opt?: Option
  options: Option[]
  kind: Kind
  title: string
  name: string
  time: string
  day: number
  costPP: number
  skipped: boolean
  placeId?: string
  place?: Place
  idx: number
  mode: Mode
}

export function placeOf(c: TripContent, id?: string): Place | undefined {
  return id ? c.places[id] : undefined
}

export function rows(trip: Trip): Row[] {
  const c = trip.content, byId = new Map(c.items.map(i => [i.id, i]))
  const out: Row[] = []
  trip.plan.forEach((e, idx) => {
    if (e.custom) {
      const cu = e.custom
      const place = cu.lat != null && cu.lon != null ? { lat: cu.lat, lon: cu.lon, label: cu.place || cu.title, query: cu.place || undefined } : undefined
      out.push({ entry: e, options: [], kind: cu.kind, title: cu.title, name: cu.place || cu.title, time: e.time ?? '12:00', day: e.day,
        costPP: e.skipped ? 0 : actualPP(e, trip.people) ?? cu.cost, skipped: e.skipped, place, idx, mode: modeOf(trip, e.day) })
      return
    }
    const it = e.ref ? byId.get(e.ref) : undefined
    const mode = modeOf(trip, e.day)
    if (!it || !itemVisible(it, mode)) return
    const opt = selectedOption(it, e, mode)
    const placeId = opt?.place ?? it.place
    out.push({
      entry: e, item: it, opt, options: allOptions(it, e, mode), kind: it.kind, title: it.title, name: opt?.name ?? it.title,
      time: resolveTime(e, it, opt, mode), day: e.day,
      costPP: e.skipped ? 0 : actualPP(e, trip.people) ?? perPerson(opt, trip.people),
      skipped: e.skipped, placeId, place: placeOf(c, placeId), idx, mode,
    })
  })
  return out.sort((a, b) => a.day - b.day || a.time.localeCompare(b.time) || a.idx - b.idx)
}

/** 這一天有沒有依交通方式而不同的項目（有才顯示切換） */
export function dayHasModes(trip: Trip, day: number) {
  const byId = new Map(trip.content.items.map(i => [i.id, i]))
  return trip.plan.some(e => e.day === day && e.ref && (() => { const it = byId.get(e.ref!); return !!it && (!!it.modes || it.options.some(o => o.mode)) })())
}
/** 這一天代表的位置：住宿地，否則當天路線最後一點 */
export function dayLocation(trip: Trip, day: number): Place | undefined {
  const r = rows(trip).filter(r => r.day === day && !r.skipped)
  const hotel = [...r].reverse().find(x => x.kind === 'hotel' && x.place)
  if (hotel?.place) return hotel.place
  const pts = dayRoutes(trip)[day]
  return pts?.[pts.length - 1]?.place
}

export function dayCount(trip: Trip) {
  return Math.max(trip.content.days.length, trip.meta.days, 1)
}

/* ---------- 費用 ---------- */
export function costs(trip: Trip) {
  const by: Record<Kind, number> = { transport: 0, hotel: 0, meal: 0, sight: 0 }
  for (const r of rows(trip)) by[r.kind] += r.costPP
  const pp = Object.values(by).reduce((a, b) => a + b, 0)
  return { by, pp: Math.round(pp), total: Math.round(pp) * trip.people }
}

/* ---------- 路線 ---------- */
export interface RoutePoint { key: string; place: Place; rowId?: string; n?: number }
export function dayRoutes(trip: Trip): RoutePoint[][] {
  const c = trip.content, all = rows(trip), n = dayCount(trip)
  const res: RoutePoint[][] = []
  for (let d = 0; d < n; d++) {
    const pts: RoutePoint[] = []
    const push = (key: string | undefined, place: Place | undefined, rowId?: string) => {
      if (!place || !key) return
      const last = pts[pts.length - 1]
      if (last && (last.key === key || (Math.abs(last.place.lat - place.lat) < 1e-4 && Math.abs(last.place.lon - place.lon) < 1e-4))) {
        if (rowId && !last.rowId) last.rowId = rowId
        return
      }
      pts.push({ key, place, rowId })
    }
    const prev = res[d - 1]
    if (prev?.length) push(prev[prev.length - 1].key, prev[prev.length - 1].place)
    for (const r of all.filter(r => r.day === d && !r.skipped)) {
      if (r.item) {
        push(r.item.from, placeOf(c, r.item.from))
        push(r.placeId, r.place, r.entry.id)
        push(r.item.to, placeOf(c, r.item.to))
      } else if (r.place) push('c-' + r.entry.id, r.place, r.entry.id)
    }
    let k = 0
    pts.forEach((p, i) => { if (!(i === 0 && prev?.length)) p.n = ++k })
    res.push(pts)
  }
  return res
}

/** 地圖要縮放的範圍：當天的地點（不含前一天接過來的起點，除非當天只有它） */
export function dayFocus(routes: RoutePoint[][], day: number): Place[] {
  const r = routes[day] ?? []
  const own = r.filter(p => p.n).map(p => p.place)
  if (own.length >= 2) return own
  if (r.length) return r.map(p => p.place)
  return routes.flat().map(p => p.place)
}

/* ---------- Google 地圖連結 ---------- */
export const gq = (p: Place) => p.query || p.label || `${p.lat},${p.lon}`
export const gSearch = (p: Place) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(gq(p))}`
export const gSearchName = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
export const gPhotos = (q: string) => `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(q)}`
export function gDir(pts: Place[], mode: Mode) {
  if (pts.length < 2) return pts[0] ? gSearch(pts[0]) : ''
  const ll = (p: Place) => `${p.lat},${p.lon}`
  const mid = pts.slice(1, -1).slice(0, 9)
  let u = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(ll(pts[0]))}&destination=${encodeURIComponent(ll(pts[pts.length - 1]))}`
  if (mid.length) u += `&waypoints=${mid.map(ll).map(encodeURIComponent).join('%7C')}`
  if (mode === 'car') u += '&travelmode=driving'
  else if (!mid.length) u += '&travelmode=transit'
  return u
}

/* ---------- 距離 ---------- */
export function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371, t = Math.PI / 180
  const dLat = (b.lat - a.lat) * t, dLon = (b.lon - a.lon) * t
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/* ---------- 租車與自駕交通 ---------- */
const PUBLIC_ICONS = ['train', 'bus', 'plane']
/** 非大眾運輸的交通（自駕、計程車、步行）：時間軸上只畫一行，不佔一張卡片 */
export function isLineTransport(r: Row) {
  if (r.kind !== 'transport' || !r.opt) return false
  if (r.opt.mode === 'transit' || PUBLIC_ICONS.includes(r.opt.icon ?? '')) return false
  return r.opt.mode === 'car' || ['car', 'taxi', 'walk'].includes(r.opt.icon ?? '') || !!r.opt.rental || /租車|レンタカー|還車|返却|自駕|開車/.test(r.opt.name + r.title)
}
function rentalRole(r: Row): 'pickup' | 'dropoff' | undefined {
  if (r.kind !== 'transport' || !r.opt) return undefined
  if (r.opt.rental) return r.opt.rental
  if (/還車|返車|返却/.test(r.title + r.opt.name)) return 'dropoff'
  if (/租車|レンタカー|rent a car|rental/i.test(r.opt.name)) return 'pickup'
  return undefined
}
/** 整趟旅程的取車（第一個）與還車（最後一個）項目 */
export function rentalMarks(trip: Trip): Record<string, 'pickup' | 'dropoff'> {
  const list = rows(trip).filter(r => !r.skipped).sort((a, b) => a.day - b.day || a.time.localeCompare(b.time))
  const out: Record<string, 'pickup' | 'dropoff'> = {}
  const pick = list.find(r => rentalRole(r) === 'pickup')
  const drops = list.filter(r => rentalRole(r) === 'dropoff')
  if (pick) out[pick.entry.id] = 'pickup'
  if (drops.length) out[drops[drops.length - 1].entry.id] = 'dropoff'
  return out
}
/** 取車／還車地點名稱 */
export function rentalShop(trip: Trip, r: Row, role: 'pickup' | 'dropoff') {
  if (r.opt?.shop) return r.opt.shop
  const p = role === 'pickup' ? placeOf(trip.content, r.item?.from) : r.place ?? placeOf(trip.content, r.item?.to)
  if (role === 'dropoff') { const n = (r.opt?.name ?? '').replace(/還車|返車|返却/g, '').trim(); if (n) return n }
  return p?.label ?? ''
}
