export type Mode = 'car' | 'transit'
export type Kind = 'transport' | 'sight' | 'meal' | 'hotel'
export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'off'
export type Icon = 'train' | 'bus' | 'car' | 'plane' | 'taxi' | 'walk'

export interface Option {
  id: string
  name: string
  short?: string
  sub?: string
  mode?: Mode
  icon?: Icon
  time?: string
  arrive?: string
  duration?: string
  summary: string
  details?: string[]
  hours?: string
  status?: { label: string; tone: Tone }
  rating?: { source: string; score: string }
  cost?: { amount: number; per: 'person' | 'group'; note?: string }
  links?: { label: string; url: string }[]
  image?: string
  place?: string
  rental?: 'pickup' | 'dropoff' // 租車：取車／還車
  shop?: string // 租車公司與店名
}

export interface Item {
  id: string
  day: number // 0 起
  time: string
  timeTransit?: string
  kind: Kind
  title: string
  modes?: Mode[]
  optional?: boolean
  place?: string
  from?: string
  to?: string
  options: Option[]
}

export interface Place { lat: number; lon: number; label: string; query?: string }

export interface DayInfo { title: string; night?: string; sunrise?: string; sunset?: string; tips: string[] }

export interface TripContent {
  days: DayInfo[]
  places: Record<string, Place>
  items: Item[]
  checklist: { id: string; label: string; due?: string }[]
  currency: string
  cover?: string
}

export interface CustomItem { title: string; kind: Kind; detail: string; cost: number; place?: string; lat?: number; lon?: number }

export interface PlanEntry {
  id: string
  ref?: string
  day: number
  time?: string
  skipped: boolean
  note: string
  sel: Partial<Record<Mode | 'any', string>>
  custom?: CustomItem
  extra?: Option[] // 使用者自訂的方案（id 以 u- 開頭）
  actual?: number // 自訂／實際費用，有填就取代估算
  actualPer?: 'person' | 'group' // actual 的計算方式，預設全團總額
  stay?: number // 自訂停留時間（分鐘）
  confirmed?: boolean // 已確定（住宿、交通）：不主動顯示備案
  fixed?: { dep: string; arr: string; label: string; fromStop?: string; toStop?: string } // 選定的大眾運輸班次
}

export type Slot = '早' | '中午' | '下午' | '晚' | '不限'
export type TransportPref = 'car' | 'transit' | 'both'
export type Budget = '精省' | '中低' | '中等' | '寬裕'
export type Pace = '悠閒' | '適中' | '緊湊'

export interface TripMeta {
  destination: string
  origin: string
  name: string
  startDate: string // YYYY-MM-DD
  slot: Slot
  days: number
  transport: TransportPref
  dayTransport?: TransportPref[] // 每天的交通偏好
  budget: Budget
  pace: Pace
  lodging: string
  interests: string[]
  diet: string
  mustGo: string
  avoid: string
  other: string
}

export interface Trip {
  id: string
  meta: TripMeta
  content: TripContent
  mode: Mode
  dayModes: Mode[] // 每天目前顯示的交通方式
  people: number
  plan: PlanEntry[]
  checks: Record<string, boolean>
  extraChecks: { id: string; label: string }[]
  hiddenChecks?: string[] // 刪除的 AI 待辦
  dayEdits: Record<string, { title?: string; night?: string }>
  createdAt: number
  updatedAt: number
}

export const KIND_LABEL: Record<Kind, string> = { transport: '交通', hotel: '住宿', meal: '餐飲', sight: '門票・體驗' }
export const KIND_SHORT: Record<Kind, string> = { transport: '交通', hotel: '住宿', meal: '用餐', sight: '景點' }
export const KIND_ORDER: Kind[] = ['transport', 'hotel', 'meal', 'sight']
export const MODE_LABEL: Record<Mode, string> = { car: '自駕', transit: '大眾運輸' }
export const INTERESTS = ['自然', '美食', '溫泉', '文化', '購物', '攝影', '野生動物', '冬季活動', '親子', '夜生活', '藝術', '戶外']
