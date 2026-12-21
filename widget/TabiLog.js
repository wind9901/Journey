// Scriptable for iPhone. Run once in the app to configure.
const key = 'tabilog.widget'
const cache = key + '.snapshot'
if (config.runsInApp) {
  const form = new Alert()
  form.title = 'たびログ・連接行程'
  form.message = '從たびログ的 Widget 設定頁複製手機設定，再貼到下方。'
  form.addSecureTextField('貼上手機設定')
  form.addAction('儲存')
  form.addAction('預覽目前設定')
  form.addDestructiveAction('清除設定與快取')
  form.addCancelAction('取消')
  const action = await form.presentAlert()
  if (action === 0) {
    let setup
    try { setup = JSON.parse(form.textFieldValue(0).trim()) } catch { throw Error('請貼上完整的手機設定') }
    const { url, secret } = setup || {}
    if (typeof url !== 'string' || !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url) ||
        typeof secret !== 'string' || secret.length < 32) throw Error('請確認設定內容')
    Keychain.set(key, JSON.stringify({ url, secret }))
    if (Keychain.contains(cache)) Keychain.remove(cache)
  }
  if (action === 2) {
    if (Keychain.contains(key)) Keychain.remove(key)
    if (Keychain.contains(cache)) Keychain.remove(cache)
  }
}

async function refresh() {
  if (!Keychain.contains(key)) return null
  const { url, secret } = JSON.parse(Keychain.get(key))
  const request = new Request(url)
  request.method = 'POST'
  request.body = secret
  request.headers = { 'Content-Type': 'text/plain' }
  request.timeoutInterval = 8
  try {
    const data = await request.loadJSON()
    if (data.error) {
      if (Keychain.contains(cache)) Keychain.remove(cache)
      return null
    }
    if (!Array.isArray(data.stops) || !data.start) throw Error('format')
    Keychain.set(cache, JSON.stringify(data))
    return data
  } catch {
    return Keychain.contains(cache) ? { ...JSON.parse(Keychain.get(cache)), stale: true } : null
  }
}

const trip = await refresh()
const w = new ListWidget()
w.backgroundColor = Color.dynamic(new Color('#F4F1EA'), new Color('#1F1D1A'))
function line(value, size, red = false) {
  const text = w.addText(value)
  text.font = Font.mediumSystemFont(size)
  text.textColor = red ? Color.dynamic(new Color('#B8392A'), new Color('#F08A72')) :
    Color.dynamic(new Color('#292724'), new Color('#F4F1EA'))
  text.lineLimit = 1
  text.minimumScaleFactor = 0.7
}
const now = new Date()
let refreshAt = now.getTime() + 30 * 60000
if (!trip) line('請在 Scriptable 設定或檢查連線', 14)
else {
  const upcoming = trip.stops.map(s => {
    const date = new Date(trip.start + 'T' + s.time + ':00')
    date.setDate(date.getDate() + s.day)
    return { ...s, date }
  }).filter(s => s.date.getTime() + 60000 > now.getTime())
  line((trip.stale ? '快取・' : '') + trip.name, 13)
  w.addSpacer(6)
  const next = upcoming[0]
  if (next) {
    refreshAt = Math.min(refreshAt, next.date.getTime() + 60000)
    line((next.date.getMonth() + 1) + '/' + next.date.getDate() + '  ' + next.time, 21, true)
    line(next.title, 16)
    if (next.place) line(next.place, 12)
    w.url = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(next.place || next.title)
    if (config.widgetFamily === 'large') {
      for (const s of upcoming.slice(1, 6)) {
        w.addSpacer(8)
        line((s.date.getMonth() + 1) + '/' + s.date.getDate() + '  ' + s.time + '  ' + s.title, 14)
      }
    }
  } else line('沒有後續行程', 16, true)
}
w.refreshAfterDate = new Date(refreshAt)
Script.setWidget(w)
if (config.runsInApp) await w.presentMedium()
Script.complete()
