/* 範例：道東跨年四日（自駕／大眾運輸兩種都排）。費用為估算，正式資料請用 AI 規劃或匯入行程檔取代。 */
const P = (id: string, name: string, lat: number, lng: number, query = name) => ({ id, name, query, lat, lng })
const C = (amount: number, per: 'person' | 'group' = 'person', note?: string) => ({ amount, per, ...(note ? { note } : {}) })
const S = (label: string, tone: 'ok' | 'warn' | 'bad' | 'info') => ({ label, tone })

export const SAMPLE = {
  title: '道東 跨年四日',
  currency: 'JPY',
  meta: {
    destination: '北海道 道東', origin: '札幌', name: '道東 跨年四日', startDate: '2026-12-29', slot: '下午', days: 4,
    transport: 'both', budget: '中低', pace: '適中', lodging: '溫泉旅館優先', interests: ['溫泉', '自然', '冬季活動', '親子'],
    diet: '', mustGo: '摩周湖、阿寒湖', avoid: '', other: '小孩小學二年級',
  },
  people: 3,
  mode: 'car',
  days: [
    { date: '2026-12-29', title: '札幌 → 釧路', night: '釧路', sunrise: '06:58', sunset: '15:46', tips: ['年末道東道可能積雪，出發前查道路資訊', '釧路晚上很冷，記得帽子手套'] },
    { date: '2026-12-30', title: '釧路 → 川湯溫泉', night: '川湯溫泉', sunrise: '06:59', sunset: '15:44', tips: ['硫黃山步道結冰，穿防滑鞋'] },
    { date: '2026-12-31', title: '川湯 → 阿寒湖・除夕', night: '阿寒湖溫泉', sunrise: '07:01', sunset: '15:47', tips: ['不少設施 12/31–1/3 休，出發前再確認', '阿寒湖畔ビジターセンター 12/29–1/3 休'] },
    { date: '2027-01-01', title: '阿寒湖 → 札幌', night: '', sunrise: '07:01', sunset: '15:48', tips: ['元旦部分餐廳休息，帶點零食上路'] },
  ],
  places: [
    P('sapporo', '札幌駅', 43.0687, 141.3508), P('kushiro', '釧路駅', 42.9905, 144.382),
    P('robata', '炉ばた 煉瓦', 42.984, 144.387, '炉ばた煉瓦 釧路'), P('izumiya', 'レストラン泉屋 本店', 42.9845, 144.3845),
    P('moo', '釧路フィッシャーマンズワーフMOO', 42.9846, 144.3858), P('lavista', 'ラビスタ釧路川', 42.9856, 144.388),
    P('prince', '釧路プリンスホテル', 42.982, 144.388), P('toyoko', '東横INN 釧路十字街', 42.9852, 144.3855),
    P('washo', '和商市場', 42.989, 144.38), P('kawayu', '川湯温泉', 43.637, 144.435), P('kawayueki', '川湯温泉駅', 43.6158, 144.4562),
    P('iozan', '硫黄山（アトサヌプリ）', 43.611, 144.438), P('ashiyu', '川湯温泉 足湯', 43.6368, 144.436),
    P('sunayu', '砂湯', 43.62, 144.343, '砂湯 屈斜路湖'), P('wakoto', '和琴半島', 43.577, 144.324),
    P('tsutsuji', 'つつじヶ原自然探勝路', 43.623, 144.44), P('kanko', '川湯観光ホテル', 43.6352, 144.4342),
    P('kinkiyu', 'お宿 欣喜湯', 43.6378, 144.4365), P('misono', '御園ホテル', 43.636, 144.435),
    P('mashu1', '摩周湖第一展望台', 43.5585, 144.525), P('tawa', '多和平展望台', 43.498, 144.627),
    P('ramen', '弟子屈ラーメン 総本店', 43.489, 144.46), P('mashueki', '道の駅 摩周温泉', 43.486, 144.457),
    P('sogaku', '双岳台', 43.443, 144.162), P('soko', '双湖台', 43.46, 144.168),
    P('akanko', '阿寒湖温泉', 43.4335, 144.094), P('gozensui', 'ホテル御前水', 43.433, 144.0965),
    P('newakan', 'ニュー阿寒ホテル', 43.4322, 144.0925), P('forest', 'THE FOREST 阿寒', 43.434, 144.094),
    P('kotan', '阿寒湖アイヌコタン', 43.4318, 144.0878), P('ikoro', '阿寒湖アイヌシアター イコロ', 43.4319, 144.0882),
    P('poronno', '民芸喫茶 ポロンノ', 43.4319, 144.0876), P('bokke', 'ボッケ遊歩道', 43.437, 144.095),
    P('panchou', '元祖豚丼のぱんちょう', 42.9188, 143.204), P('tokachi', '十勝平原SA', 42.965, 143.03),
  ],
  items: [
    { day: 1, time: '13:00', kind: 'transport', title: '札幌 → 釧路', from: 'sapporo', to: 'kushiro', options: [
      { name: '租車自駕（道東道）', short: '自駕', mode: 'car', icon: 'car', rental: 'pickup', shop: 'トヨタレンタカー 札幌駅北口店', time: '13:00', arrive: '17:30', duration: '約 4.5 小時・約 300 km', summary: '札幌站前取車，走道東道到釧路。冬季務必選 4WD＋雪胎，記得加兒童座椅。', cost: C(66000, 'group', '4 日租車＋油資＋高速費概算'), status: S('需預約', 'warn') },
      { name: '租車（一般道 國道 38 號）', short: '一般道', mode: 'car', icon: 'car', time: '12:30', arrive: '18:30', duration: '約 6 小時・約 310 km', summary: '不走高速省過路費，但冬季路況慢。', cost: C(58000, 'group', '租車＋油資概算'), status: S('較慢', 'info') },
      { name: 'JR 特急おおぞら', short: '特急', mode: 'transit', icon: 'train', time: '14:00', arrive: '18:00', duration: '約 4 小時', summary: '札幌直達釧路，車上可休息。年末返鄉潮，指定席要早買。', cost: C(9990, 'person', '指定席概算'), status: S('時刻請以 JR 北海道為準', 'warn') },
      { name: '都市間巴士 スターライト釧路号', short: '巴士', mode: 'transit', icon: 'bus', time: '13:30', arrive: '19:00', duration: '約 5.5 小時', summary: '比 JR 便宜，中途有休息站。', cost: C(5880), status: S('年末班次請查詢', 'warn') },
    ] },
    { day: 1, time: '18:30', kind: 'meal', title: '晚餐：釧路', place: 'robata', options: [
      { name: '炉ばた 煉瓦', sub: '釧路爐端燒', summary: '倉庫改建的爐端燒，自己烤海鮮，小孩也很有參與感。', hours: '17:00–23:00', cost: C(5000), status: S('年末營業請確認', 'info'), place: 'robata' },
      { name: 'レストラン泉屋 本店', sub: '洋食・スパカツ', summary: '釧路名物「スパカツ」，份量大、價格親民。', hours: '11:00–21:00', cost: C(1500), place: 'izumiya' },
      { name: '釧路フィッシャーマンズワーフMOO', sub: '屋台・市場', summary: '室內商場，冬天不用在外面排隊。', cost: C(2500), place: 'moo' },
    ] },
    { day: 1, time: '20:00', kind: 'hotel', title: '入住：釧路', place: 'lavista', options: [
      { name: 'ラビスタ釧路川', sub: '大浴場・含早餐', summary: '頂樓天然溫泉大浴場，早餐海鮮自助很有名。', cost: C(9800), place: 'lavista' },
      { name: '釧路プリンスホテル', sub: '城市飯店', summary: '高樓層可看港景，房間較大。', cost: C(8000), place: 'prince' },
      { name: '東横INN 釧路十字街', sub: '商務旅館', summary: '最省的選擇，含簡單早餐。', cost: C(6500), place: 'toyoko' },
    ] },

    { day: 2, time: '08:00', kind: 'meal', title: '早餐：和商市場', place: 'washo', options: [
      { name: '和商市場 勝手丼', summary: '白飯自己挑海鮮配料，小孩可選鮭魚卵、玉子燒。', hours: '8:00–17:00', cost: C(2500), status: S('年末營業至 12/31，請確認', 'warn'), place: 'washo' },
      { name: '飯店早餐', summary: '含於住宿，不用出門。', cost: C(0), place: 'lavista' },
    ] },
    { day: 2, time: '10:00', kind: 'transport', title: '釧路 → 川湯溫泉', from: 'kushiro', to: 'kawayu', options: [
      { name: '自駕 國道 391 號', mode: 'car', icon: 'car', time: '10:00', arrive: '11:30', duration: '約 1.5 小時・約 80 km', summary: '經釧路濕原東側北上，沿途可能看到丹頂鶴。', cost: C(0, 'person', '已含於租車') },
      { name: 'JR 釧網本線＋計程車', mode: 'transit', icon: 'train', time: '10:00', arrive: '12:00', duration: '約 2 小時', summary: '普通列車到川湯温泉駅，再轉計程車約 10 分到溫泉街。', cost: C(2900), status: S('班次少，時刻請查詢', 'warn') },
    ] },
    { day: 2, time: '12:00', kind: 'meal', title: '午餐：川湯／弟子屈', place: 'kawayu', options: [
      { name: '川湯溫泉街 食堂', summary: '溫泉街簡餐、拉麵。', cost: C(1500), place: 'kawayu' },
      { name: '弟子屈ラーメン 総本店', summary: '魚介醬油拉麵，在地人氣店。', hours: '10:30–20:00', cost: C(1300), mode: 'car', place: 'ramen' },
    ] },
    { day: 2, time: '13:30', kind: 'sight', title: '硫黃山', place: 'iozan', options: [
      { name: '硫黄山（アトサヌプリ）', summary: '噴氣孔就在步道旁冒煙，小孩很有感。', hours: '全天開放（休息站冬季縮短）', cost: C(0), status: S('步道結冰注意', 'info'), place: 'iozan' },
      { name: '川湯温泉 足湯', summary: '溫泉街免費足湯，暖身好去處。', cost: C(0), place: 'ashiyu' },
    ] },
    { day: 2, time: '15:00', kind: 'sight', title: '砂湯・和琴半島', modes: ['car'], place: 'sunayu', options: [
      { name: '砂湯', summary: '屈斜路湖畔挖沙就會冒出溫泉，冬天常有天鵝。', cost: C(0), place: 'sunayu' },
      { name: '和琴半島', summary: '湖畔短程散步，看結冰湖面。', cost: C(0), place: 'wakoto' },
    ] },
    { day: 2, time: '15:00', kind: 'sight', title: '雪原散步', modes: ['transit'], place: 'tsutsuji', options: [
      { name: 'つつじヶ原自然探勝路', summary: '從溫泉街走得到的雪原步道。', cost: C(0), place: 'tsutsuji' },
      { name: '川湯溫泉街散步', summary: '輕鬆版，順便泡足湯。', cost: C(0), place: 'kawayu' },
    ] },
    { day: 2, time: '17:00', kind: 'hotel', title: '入住：川湯溫泉', place: 'kanko', options: [
      { name: '川湯観光ホテル', sub: '一泊二食', summary: '溫泉街中心，強酸性硫磺泉。', cost: C(11000), place: 'kanko' },
      { name: 'お宿 欣喜湯', sub: '一泊二食・源泉掛け流し', summary: '露天風呂寬敞。', cost: C(13000), place: 'kinkiyu' },
      { name: '御園ホテル', sub: '一泊二食', summary: '價格最實惠。', cost: C(10000), place: 'misono' },
    ] },

    { day: 3, time: '09:00', kind: 'sight', title: '摩周湖', place: 'mashu1', options: [
      { name: '摩周湖第一展望台', summary: '冬季唯一能開車抵達的展望台，晴天湖面很藍。', hours: '全天', cost: C(0), status: S('冬季停車場開放', 'ok'), place: 'mashu1' },
      { name: '多和平展望台', mode: 'car', summary: '360 度地平線，可順路去。', cost: C(0), place: 'tawa' },
    ] },
    { day: 3, time: '10:30', kind: 'transport', title: '川湯 → 阿寒湖', from: 'mashu1', to: 'akanko', options: [
      { name: '自駕 經弟子屈・雙岳台', mode: 'car', icon: 'car', time: '10:30', arrive: '14:30', duration: '約 1.5 小時・約 70 km（含停留）', summary: '經阿寒橫斷道路，雪況差時慢慢開。', cost: C(0, 'person', '已含於租車') },
      { name: '觀光計程車包車', mode: 'transit', icon: 'taxi', time: '09:00', arrive: '13:30', duration: '約 4 小時', summary: '從川湯出發繞摩周湖、雙岳台，直接送到阿寒湖。', cost: C(36000, 'group'), status: S('需事先預約', 'warn') },
      { name: 'JR＋巴士經釧路', mode: 'transit', icon: 'bus', time: '09:30', arrive: '15:00', duration: '約 5.5 小時', summary: '摩周駅搭 JR 回釧路，再搭阿寒巴士到阿寒湖溫泉。', cost: C(4900), status: S('年末班次請查詢', 'warn') },
    ] },
    { day: 3, time: '11:30', kind: 'meal', title: '午餐：弟子屈', modes: ['car'], place: 'ramen', options: [
      { name: '弟子屈ラーメン 総本店', summary: '魚介醬油拉麵。', cost: C(1300), place: 'ramen' },
      { name: '道の駅 摩周温泉', summary: '簡餐與在地伴手禮。', cost: C(1200), place: 'mashueki' },
    ] },
    { day: 3, time: '13:00', kind: 'sight', title: '雙岳台', modes: ['car'], place: 'sogaku', options: [
      { name: '双岳台', summary: '雌阿寒岳、雄阿寒岳同框。', cost: C(0), place: 'sogaku' },
      { name: '双湖台', summary: '俯瞰森林中的兩座湖。', cost: C(0), place: 'soko' },
    ] },
    { day: 3, time: '15:00', kind: 'hotel', title: '入住：阿寒湖溫泉（除夕）', place: 'gozensui', options: [
      { name: 'ホテル御前水', sub: '溫泉飯店・アイヌコタン步行 5 分', summary: '源泉 100% 掛け流し、岩石露天風呂，除夕供應お正月特別料理。', cost: C(17600), status: S('12/31 價格已確認（JTB）', 'ok'), place: 'gozensui' },
      { name: 'ニュー阿寒ホテル', sub: '大型溫泉飯店', summary: '屋頂露天風呂，設施多。', cost: C(21000), status: S('跨年價格未確認', 'warn'), place: 'newakan' },
      { name: 'THE FOREST 阿寒', summary: '較新的住宿選擇。', cost: C(24000), status: S('跨年價格未確認', 'warn'), place: 'forest' },
    ] },
    { day: 3, time: '17:00', kind: 'sight', title: '阿寒湖愛努村', place: 'kotan', options: [
      { name: '阿寒湖アイヌコタン', summary: '入夜後燈光很有氣氛。', cost: C(0), status: S('街區開放；各店除夕營業時間不一', 'warn'), place: 'kotan' },
      { name: '阿寒湖アイヌシアター イコロ', summary: '古式舞蹈與ロストカムイ表演。', hours: '平常 20:00 古式舞踊、21:00 ロストカムイ', cost: C(1500), status: S('往年 12/31–1/2 休演', 'bad'), place: 'ikoro' },
    ] },
    { day: 3, time: '18:30', kind: 'meal', title: '除夕晚餐', place: 'gozensui', options: [
      { name: '飯店會席料理', summary: '含於住宿，正月特別料理。', cost: C(0, 'person', '含於住宿'), status: S('含於住宿', 'info'), place: 'gozensui' },
      { name: '民芸喫茶 ポロンノ', summary: '愛努料理。', cost: C(3000), status: S('除夕營業未公布', 'warn'), place: 'poronno' },
    ] },

    { day: 4, time: '07:00', kind: 'sight', title: '元旦：阿寒湖畔', place: 'akanko', options: [
      { name: '阿寒湖 結冰湖面散步', summary: '元旦早晨看日出與湖面。', cost: C(0), place: 'akanko' },
      { name: 'ボッケ遊歩道', summary: '冒泡的泥火山步道。', cost: C(0), place: 'bokke' },
    ] },
    { day: 4, time: '09:30', kind: 'sight', title: '冰上活動', optional: true, place: 'akanko', options: [
      { name: '阿寒湖 冰上活動', summary: '雪上香蕉船、冰上腳踏車等。', cost: C(2000), status: S('冰況未穩可能延後開放', 'warn'), place: 'akanko' },
    ] },
    { day: 4, time: '11:00', kind: 'transport', title: '阿寒湖 → 札幌', from: 'akanko', to: 'sapporo', options: [
      { name: '自駕 經足寄 IC 道東道', mode: 'car', icon: 'car', time: '11:00', arrive: '17:30', duration: '約 5 小時・約 330 km', summary: '中途在帶廣或十勝吃午餐。', cost: C(0, 'person', '已含於租車') },
      { name: '阿寒巴士＋JR 特急おおぞら', mode: 'transit', icon: 'bus', time: '10:00', arrive: '19:30', duration: '約 9 小時（含轉乘）', summary: '阿寒湖溫泉搭巴士到釧路站，再搭特急回札幌。', cost: C(12500), status: S('元旦班次請查詢', 'warn') },
    ] },
    { day: 4, time: '13:00', kind: 'meal', title: '午餐：回程途中', place: 'panchou', options: [
      { name: '元祖豚丼のぱんちょう', mode: 'car', summary: '帶廣名物豚丼。', cost: C(1500), status: S('元旦可能休息', 'warn'), place: 'panchou' },
      { name: '十勝平原SA', mode: 'car', summary: '高速上解決。', cost: C(1200), place: 'tokachi' },
      { name: '釧路站便當', mode: 'transit', summary: '轉車時買便當上車吃。', cost: C(1300), place: 'kushiro' },
    ] },
    { day: 4, time: '17:30', kind: 'transport', title: '還車', modes: ['car'], place: 'sapporo', options: [
      { name: '札幌站前 還車', icon: 'car', rental: 'dropoff', shop: 'トヨタレンタカー 札幌駅北口店', summary: '還車前加滿油。', cost: C(0), place: 'sapporo' },
    ] },
  ],
  checklist: [
    { label: '租車（4WD＋雪胎＋兒童座椅）', due: '儘早' },
    { label: '12/29 JR 特急指定席（大眾運輸版）', due: '乘車日 1 個月前開賣' },
    { label: '川湯溫泉住宿 12/30', due: '儘早' },
    { label: 'ホテル御前水 12/31', due: '已確認' },
    { label: '觀光計程車包車（大眾運輸版）', due: '1 週前' },
  ],
}
