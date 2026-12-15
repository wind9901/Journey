import type { TripMeta } from './types'

const TR: Record<string, string> = { car: '自駕', transit: '大眾運輸', both: '自駕與大眾運輸兩種都排' }

function transportText(m: TripMeta) {
  const d = Array.from({ length: m.days }, (_, i) => m.dayTransport?.[i] ?? m.transport)
  if (d.every(x => x === d[0])) return TR[d[0]]
  return d.map((x, i) => `第 ${i + 1} 天${TR[x]}`).join('、')
}
const anyBoth = (m: TripMeta) => Array.from({ length: m.days }, (_, i) => m.dayTransport?.[i] ?? m.transport).some(x => x === 'both')

export function buildPrompt(m: TripMeta, people: number) {
  const seg = (label: string, v: string | undefined) => (v && v.trim() ? `${label} ${v.trim()}` : '')
  const need = [
    seg('出發地', m.origin),
    seg('目的地', m.destination),
    m.startDate ? `${m.startDate} ${m.slot === '不限' ? '' : m.slot}出發，共 ${m.days} 天（最後一天回出發地）`.replace('  ', ' ') : `共 ${m.days} 天（最後一天回出發地）`,
    `${people} 人`,
    seg('交通', transportText(m)),
    seg('預算', m.budget),
    seg('步調', m.pace),
    seg('住宿', m.lodging),
    seg('興趣', m.interests.join('、')),
    seg('飲食', m.diet),
    seg('必去', m.mustGo),
    seg('想避開', m.avoid),
    seg('其他', m.other),
  ].filter(Boolean).join('；')

  const lines = [
    `你是熟悉「${m.destination}」的在地旅遊規劃師。請先上網查最新資訊，再規劃完整行程。`,
    '',
    `【需求】${need}`,
    '',
    '【方法】',
    '1. 每個項目（交通、景點、用餐、住宿）都要有主方案＋至少 1 個備案；每餐 2–3 間。',
    '2. 查證當天是否營業／運行（含年末年初、定休日），寫進 status：確認 ok、未公布 warn、休業 bad、提醒 info。查不到就明說。',
    '3. 交通寫班次、time / arrive、duration、票價；自駕寫車程與距離。',
    '4. 餐廳、住宿附評分（註明來源）、營業時間、每人價格；景點寫 1–2 句簡介、開放時間、門票。',
    '5. 每個地點都要有 lat / lng（小數 4 位）和 query（當地語言名稱）。',
    '6. 用當地貨幣；per 寫 person 或 group（全團均分）。',
    '7. 列出要預約或購票的 checklist 與截止時間。只用真實資訊，不要捏造網址。',
    '8. 第二天起，每天的行程都從前一晚的住宿地出發：當天第一個交通項目的 from（或第一個項目的地點）必須是前一晚住宿的 place id。',
    '9. 自駕（租車）時：第一段開車的交通方案加 "rental":"pickup" 和 "shop"（租車公司＋取車店名），from 是取車地點；還車時另立一個 title 為「還車」的 transport 項目，place 是還車地點，方案加 "rental":"dropoff" 和 "shop"。',
    '',
    '【輸出】只輸出 JSON：',
    '{"title":"","currency":"JPY",',
    ' "days":[{"date":"","title":"","night":"","sunrise":"","sunset":"","tips":[]}],',
    ' "places":[{"id":"","name":"","query":"","lat":0,"lng":0}],',
    ' "items":[{"day":1,"time":"HH:MM","kind":"transport|sight|meal|hotel","title":"","place":"","from":"","to":"",',
    '   "options":[{"name":"","short":"","sub":"","summary":"","time":"","arrive":"","duration":"","hours":"",',
    '     "status":{"label":"","tone":"ok"},"rating":{"source":"","score":""},',
    '     "cost":{"amount":0,"per":"person"},"details":[],"links":[{"label":"","url":""}],"place":"","icon":"","mode":"","rental":"","shop":""}]}],',
    ' "checklist":[{"label":"","due":""}]}',
    `規則：day 1–${m.days}，days 共 ${m.days} 筆；options 第一個是主方案；place / from / to 要對應 places 的 id；icon 可用 train、bus、car、plane、taxi、walk。`,
  ]
  if (anyBoth(m)) lines.push('※ 自駕和大眾運輸不同的方案，在 option 加 "mode":"car" 或 "transit"；只適用其中一種的項目，在 item 加 "modes"。')
  return lines.join('\n')
}
