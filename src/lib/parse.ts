import type { DayInfo, Icon, Item, Kind, Mode, Option, Place, Tone, TripContent, TripMeta } from './types'
import { uid } from './utils'

/* 寬鬆匯入：剝掉 ``` 圍欄、取第一個 { 到最後一個 }、修正各種小錯 */

type Any = Record<string, unknown>
const isObj = (v: unknown): v is Any => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown, max = 400): string => (typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' ? String(v) : '')
const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? parseFloat(v.replace(/[,，\s¥$]/g, '')) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) ? n : undefined
}
const KINDS: Kind[] = ['transport', 'sight', 'meal', 'hotel']
const TONES: Tone[] = ['ok', 'warn', 'bad', 'info', 'off']
const ICONS: Icon[] = ['train', 'bus', 'car', 'plane', 'taxi', 'walk']
const MODES: Mode[] = ['car', 'transit']

export function normTime(v: unknown): string | undefined {
  const s = str(v, 20)
  const m = s.match(/(\d{1,2})\s*[:：時]\s*(\d{1,2})?/)
  if (!m) return undefined
  const h = +m[1], mi = m[2] ? +m[2] : 0
  if (h > 29 || mi > 59) return undefined
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`
}
export const safeUrl = (v: unknown) => {
  const s = str(v, 2000)
  return /^https?:\/\/[^\s]+$/i.test(s) ? s : ''
}

export function extractJson(text: string): unknown {
  let t = text.replace(/```(?:json|JSON)?/g, '')
  const a = t.indexOf('{'), b = t.lastIndexOf('}')
  if (a < 0 || b <= a) throw new Error('找不到 JSON 內容（需要以 { 開頭、} 結尾）')
  t = t.slice(a, b + 1)
  try { return JSON.parse(t) } catch {
    // 常見錯誤：結尾多餘逗號、全形引號
    const fixed = t.replace(/,\s*([}\]])/g, '$1').replace(/[“”]/g, '"')
    try { return JSON.parse(fixed) } catch (e) { throw new Error('JSON 格式有誤：' + (e as Error).message) }
  }
}

function parseOption(o: unknown): Option | null {
  if (!isObj(o)) return null
  const name = str(o.name, 120) || str(o.title, 120)
  if (!name) return null
  const st = isObj(o.status) ? o.status : undefined
  const ra = isObj(o.rating) ? o.rating : undefined
  const co = isObj(o.cost) ? o.cost : typeof o.cost === 'number' ? { amount: o.cost, per: 'person' } : undefined
  const amt = co ? num(co.amount) : undefined
  const links = Array.isArray(o.links)
    ? o.links.filter(isObj).map(l => ({ label: str(l.label, 40) || '連結', url: safeUrl(l.url) })).filter(l => l.url)
    : []
  const opt: Option = {
    id: uid(),
    name,
    summary: str(o.summary, 600) || str(o.desc, 600),
  }
  const s = (k: keyof Option, v: string) => { if (v) (opt as unknown as Any)[k] = v }
  s('short', str(o.short, 60)); s('sub', str(o.sub, 160)); s('arrive', normTime(o.arrive) ?? '')
  s('duration', str(o.duration, 40)); s('hours', str(o.hours, 160)); s('place', str(o.place, 80))
  const t = normTime(o.time); if (t) opt.time = t
  if (MODES.includes(o.mode as Mode)) opt.mode = o.mode as Mode
  if (ICONS.includes(o.icon as Icon)) opt.icon = o.icon as Icon
  if (o.rental === 'pickup' || o.rental === 'dropoff') opt.rental = o.rental
  s('shop', str(o.shop, 80))
  if (Array.isArray(o.details)) { const d = o.details.map(x => str(x, 300)).filter(Boolean).slice(0, 12); if (d.length) opt.details = d }
  if (st && str(st.label)) opt.status = { label: str(st.label, 60), tone: TONES.includes(st.tone as Tone) ? (st.tone as Tone) : 'info' }
  if (ra && (str(ra.score) || str(ra.source))) opt.rating = { source: str(ra.source, 40), score: str(ra.score, 20) }
  if (amt !== undefined && amt >= 0) opt.cost = { amount: Math.round(amt), per: co!.per === 'group' ? 'group' : 'person', ...(str(co!.note) ? { note: str(co!.note, 120) } : {}) }
  if (links.length) opt.links = links
  const img = safeUrl(o.image); if (img) opt.image = img
  return opt
}

export interface ParsedImport {
  content: TripContent
  meta?: Partial<TripMeta>
  people?: number
  mode?: Mode
  dayModes?: Mode[]
  title: string
}

export function parseTripJson(text: string): ParsedImport {
  const j = extractJson(text)
  if (!isObj(j)) throw new Error('JSON 最外層必須是物件')

  // places：陣列或物件；lng 或 lon
  const places: Record<string, Place> = {}
  const addPlace = (id: string, p: Any) => {
    const lat = num(p.lat), lon = num(p.lon ?? p.lng)
    if (!id || lat === undefined || lon === undefined || Math.abs(lat) > 90 || Math.abs(lon) > 180) return
    places[id] = { lat: +lat.toFixed(5), lon: +lon.toFixed(5), label: str(p.name ?? p.label, 80) || id, ...(str(p.query) ? { query: str(p.query, 120) } : {}) }
  }
  if (Array.isArray(j.places)) j.places.filter(isObj).forEach((p, i) => addPlace(str(p.id, 60) || `p${i + 1}`, p))
  else if (isObj(j.places)) Object.entries(j.places).forEach(([k, p]) => isObj(p) && addPlace(k, p))

  const rawItems = Array.isArray(j.items) ? j.items.filter(isObj) : []
  const dayNums = rawItems.map(i => num(i.day)).filter((n): n is number => n !== undefined)
  const zeroBased = dayNums.some(n => n === 0)
  const rawDays = Array.isArray(j.days) ? j.days.filter(isObj) : []
  const maxDay = Math.max(rawDays.length, ...dayNums.map(n => (zeroBased ? n + 1 : n)), 1)
  const nDays = Math.min(30, maxDay)

  const days: DayInfo[] = Array.from({ length: nDays }, (_, i) => {
    const d = rawDays[i] ?? {}
    const info: DayInfo = { title: str(d.title, 80), tips: Array.isArray(d.tips) ? d.tips.map(x => str(x, 200)).filter(Boolean).slice(0, 8) : [] }
    if (str(d.night)) info.night = str(d.night, 80)
    const sr = normTime(d.sunrise), ss = normTime(d.sunset)
    if (sr) info.sunrise = sr
    if (ss) info.sunset = ss
    return info
  })

  const ref = (v: unknown) => { const s = str(v, 80); return s && places[s] ? s : undefined }
  const items: Item[] = []
  for (const r of rawItems) {
    const options = (Array.isArray(r.options) ? r.options : []).map(parseOption).filter((o): o is Option => !!o)
    if (!options.length) continue
    options.forEach(o => { if (o.place && !places[o.place]) delete o.place })
    let d = num(r.day) ?? 1
    d = Math.round(zeroBased ? d : d - 1)
    d = Math.max(0, Math.min(nDays - 1, d))
    const kind = KINDS.includes(r.kind as Kind) ? (r.kind as Kind) : 'sight'
    const it: Item = {
      id: uid(), day: d, time: normTime(r.time) ?? options[0].time ?? '12:00', kind,
      title: str(r.title, 120) || options[0].name, options,
    }
    const tt = normTime(r.timeTransit); if (tt) it.timeTransit = tt
    if (Array.isArray(r.modes)) { const m = r.modes.filter((x): x is Mode => MODES.includes(x as Mode)); if (m.length) it.modes = [...new Set(m)] }
    if (r.optional === true) it.optional = true
    const pl = ref(r.place), fr = ref(r.from), to = ref(r.to)
    if (pl) it.place = pl
    if (fr) it.from = fr
    if (to) it.to = to
    items.push(it)
  }
  if (!items.length) throw new Error('沒有任何有效的項目（每個項目至少要有一個有名稱的方案）')
  items.sort((a, b) => a.day - b.day || a.time.localeCompare(b.time))

  const checklist = (Array.isArray(j.checklist) ? j.checklist : [])
    .map(c => (isObj(c) ? { id: uid(), label: str(c.label, 160), ...(str(c.due) ? { due: str(c.due, 60) } : {}) } : typeof c === 'string' ? { id: uid(), label: str(c, 160) } : null))
    .filter((c): c is { id: string; label: string; due?: string } => !!c && !!c.label)

  const currency = /^[A-Z]{3}$/.test(str(j.currency)) ? str(j.currency) : 'JPY'
  const content: TripContent = { days, places, items, checklist, currency }
  const cover = safeUrl(j.cover); if (cover) content.cover = cover

  const out: ParsedImport = { content, title: str(j.title, 80) }
  if (isObj(j.meta)) out.meta = j.meta as Partial<TripMeta>
  const ppl = num(j.people); if (ppl && ppl >= 1 && ppl <= 20) out.people = Math.round(ppl)
  if (MODES.includes(j.mode as Mode)) out.mode = j.mode as Mode
  if (Array.isArray(j.dayModes)) out.dayModes = j.dayModes.slice(0, nDays).map(m => (m === 'transit' ? 'transit' : 'car'))
  return out
}
