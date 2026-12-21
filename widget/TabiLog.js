// Scriptable • たびログ. Local copies work without a network connection.
// The original Drive configuration stays in Keychain, separate from local trips.
const key = 'tabilog.widget'
const cache = key + '.snapshot'
const files = FileManager.local()
const path = files.joinPath(files.libraryDirectory(), 'tabilog-trips-v1.json')
const book = files.fileExists(path) ? JSON.parse(files.readString(path)) : { active: null, trips: [] }

function save() {
  files.writeString(path, JSON.stringify(book))
}

function readPacket(text) {
  const packet = JSON.parse(text)
  if (!packet || packet.format !== 'tabilog-widget' || packet.version !== 1 ||
      !Array.isArray(packet.trips) || !packet.trips.length) throw Error('format')
  const ids = new Set()
  const trips = packet.trips.map(t => {
    const { id, name, start, updated } = t
    if (typeof id !== 'string' || !id || ids.has(id) || typeof name !== 'string' ||
        typeof start !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(start) || !isFinite(Date.parse(start)) ||
        !Number.isSafeInteger(updated) || !Array.isArray(t.stops) || !t.stops.length) throw Error('trip')
    ids.add(id)
    const stops = t.stops.map(({ day, time, title, place }) => {
      if (!Number.isInteger(day) || day < 0 || day > 29 || typeof time !== 'string' ||
          !/^[0-2]\d:[0-5]\d$/.test(time) || typeof title !== 'string' || typeof place !== 'string') throw Error('stop')
      return { day, time, title, place }
    })
    return { id, name, start, updated, stops }
  })
  if (!ids.has(packet.active)) throw Error('selection')
  return { trips, active: packet.active }
}

async function alert(title, message, action) {
  const a = new Alert()
  a.title = title
  a.message = message
  a.addAction(action || '好')
  if (action) a.addCancelAction('取消')
  return (await a.presentAlert()) === 0
}

async function pasteTrips() {
  let packet
  try { packet = readPacket(Pasteboard.pasteString()) }
  catch {
    await alert('找不到旅程', '請在 Journey 的「iPhone 小工具」複製旅程，回來再試一次，並允許貼上。')
    return false
  }
  const active = packet.trips.find(t => t.id === packet.active)
  const ids = new Set(packet.trips.map(t => t.id))
  const replaced = book.trips.filter(t => ids.has(t.id))
  const msg = [active.name, active.start + '  ·  ' + active.stops.length + ' 站',
    '共匯入 ' + ids.size + ' 趟，更新 ' + replaced.length + ' 份手機副本。'].join('\n')
  if (!await alert('顯示這趟旅程？', msg, '加入並顯示')) return false
  book.trips = packet.trips.concat(book.trips.filter(t => !ids.has(t.id)))
  book.active = active.id
  save()
  return true
}

async function setupCloud() {
  const form = new Alert()
  form.title = 'Google Drive 自動更新'
  form.message = '貼上 Journey 進階設定中的「手機設定」。'
  form.addSecureTextField('貼上手機設定')
  form.addAction('儲存並使用雲端旅程')
  if (Keychain.contains(key)) form.addDestructiveAction('清除設定與快取')
  form.addCancelAction('取消')
  const action = await form.presentAlert()
  if (action === 0) {
    let setup
    try { setup = JSON.parse(form.textFieldValue(0).trim()) } catch {}
    const { url, secret } = setup || {}
    if (typeof url !== 'string' || !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url) ||
        typeof secret !== 'string' || secret.length < 32) {
      await alert('設定不完整', '請複製完整的手機設定。')
      return false
    }
    Keychain.set(key, JSON.stringify({ url, secret }))
    if (Keychain.contains(cache)) Keychain.remove(cache)
    book.active = null
    save()
    return true
  }
  if (action === 1) {
    if (Keychain.contains(key)) Keychain.remove(key)
    if (Keychain.contains(cache)) Keychain.remove(cache)
  }
  return false
}

async function chooseTrip() {
  const menu = new Alert()
  menu.title = 'たびログ・選擇旅程'
  const actions = []
  function add(label, handler) {
    menu.addAction(label)
    actions.push(handler)
  }
  for (const t of book.trips) {
    add((book.active === t.id ? '✓ ' : '') + t.name + ' · ' + t.start, () => {
      book.active = t.id
      save()
      return true
    })
  }
  if (Keychain.contains(key)) add((!book.active ? '✓ ' : '') + '使用雲端旅程', () => {
    book.active = null
    save()
    return true
  })
  add('從 Journey 貼上旅程', pasteTrips)
  add('設定 Google Drive', setupCloud)
  if (book.trips.length) add('移除手機副本…', async () => {
    const remove = new Alert()
    remove.title = '移除手機副本'
    remove.message = 'Journey 原始行程會保留。'
    for (const t of book.trips) remove.addDestructiveAction(t.name + ' · ' + t.start)
    remove.addCancelAction('取消')
    const i = await remove.presentSheet()
    if (i < 0) return false
    const removed = book.trips.splice(i, 1)[0]
    if (removed.id === book.active) book.active = book.trips.length ? book.trips[0].id : null
    save()
    return true
  })
  menu.addCancelAction('取消')
  const index = await menu.presentSheet()
  return index >= 0 && actions[index]()
}

async function refresh() {
  if (book.active) return book.trips.find(t => t.id === book.active)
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

async function render() {
  const trip = await refresh()
  const w = new ListWidget()
  w.backgroundColor = Color.dynamic(new Color('#FFFDF7'), new Color('#1F1D1A'))
  const picker = URLScheme.forRunningScript()
  w.url = picker
  function line(parent, value, size, red = false) {
    const text = parent.addText(value)
    text.font = Font.mediumSystemFont(size)
    text.textColor = red ? Color.dynamic(new Color('#B8392A'), new Color('#F08A72')) :
      Color.dynamic(new Color('#292724'), new Color('#F4F1EA'))
    text.lineLimit = 1
    text.minimumScaleFactor = 0.7
  }
  const now = Date.now()
  let refreshAt = now + 30 * 60000
  if (!trip) line(w, '點此選擇旅程', 15, true)
  else {
    const upcoming = trip.stops.map(s => {
      const date = new Date(trip.start + 'T00:00:00')
      const [h, m] = s.time.split(':').map(Number)
      date.setDate(date.getDate() + s.day)
      date.setHours(h, m)
      return { ...s, date }
    }).filter(s => s.date.getTime() + 60000 > now).sort((a,b) => a.date - b.date)
    const header = w.addStack()
    header.url = picker
    line(header, (trip.stale ? '快取・' : '') + trip.name, 13)
    header.addSpacer()
    line(header, '切換 ›', 12, true)
    w.addSpacer(8)
    const next = upcoming[0]
    if (next) {
      refreshAt = Math.min(refreshAt, next.date.getTime() + 60000)
      const body = w.addStack()
      body.layoutVertically()
      if (config.widgetFamily !== 'small') body.url = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(next.place || next.title)
      line(body, (next.date.getMonth() + 1) + '/' + next.date.getDate() + '  ' + next.date.toTimeString().slice(0, 5), 21, true)
      line(body, next.title, 16)
      if (next.place) line(body, next.place, 12)
      if (config.widgetFamily === 'large') {
        for (const s of upcoming.slice(1, 6)) {
          w.addSpacer(8)
          line(w, (s.date.getMonth() + 1) + '/' + s.date.getDate() + '  ' + s.date.toTimeString().slice(0, 5) + '  ' + s.title, 14)
        }
      }
    } else line(w, '沒有後續行程', 16, true)
  }
  w.refreshAfterDate = new Date(refreshAt)
  Script.setWidget(w)
  if (config.runsInApp) await w.presentMedium()
}

if (!config.runsInApp) await render()
else {
  const importing = args.queryParameters && args.queryParameters.action === 'import'
  if (await (importing ? pasteTrips() : chooseTrip())) await render()
}
Script.complete()
