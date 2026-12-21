import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true, hmr: { port: 0 }, ws: false }, optimizeDeps: { noDiscovery: true } })
after(() => server.close())
const { widgetConfig, phoneConfig, newWidgetSecret, validWidgetUrl, widgetRequest, testPhoneConnection, driveSource, phoneSource } =
  await server.ssrLoadModule('/src/lib/widget.ts')
const { phonePacket, phoneTrip, nextStop } = await server.ssrLoadModule("/src/lib/widgetTrips.ts")
const admin = 'a'.repeat(64), secret = 'b'.repeat(64)
const url = 'https://script.google.com/macros/s/deployment/exec'
const sample = id => ({
  id, meta: { name: id, startDate: '2026-12-29' }, mode: 'car', updatedAt: 5,
  content: { items: [], places: {} }, plan: [{ day: 0, time: '09:00', custom: { title: 'Next stop' }, note: 'private', actual: 500 }],
})
function createDrive(legacy = false) {
  const props = legacy ? { FILE_ID: 'file1', TRIP_ID: 'one', SECRET: secret } :
    { WIDGET_CONFIG: widgetConfig('file1', 'one', admin, secret) }
  const data = { v: 2, app: 'trip-notes', trips: [sample('one'), sample('two'), sample('deleted')], deleted: { deleted: 5 } }
  let reads = 0, writes = 0, released = 0
  const context = {
    PropertiesService: { getScriptProperties: () => ({
      getProperties: () => ({ ...props }), getProperty: k => props[k] ?? null,
      setProperty: (k, v) => { writes++; props[k] = v },
    }) },
    DriveApp: { getFileById: id => {
      assert.equal(id, 'file1'); reads++
      return { isTrashed: () => false, getBlob: () => ({ getDataAsString: () => JSON.stringify(data) }) }
    } },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => released++ }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: text => ({ setMimeType: () => text }) },
  }
  const handler = vm.runInNewContext(driveSource + '\ndoPost', context)
  const call = body => JSON.parse(handler({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }))
  return { call, props, data, counts: () => [reads, writes, released] }
}
test('generated setup uses strong independent keys; phone config excludes admin', () => {
  const a = newWidgetSecret(), s = newWidgetSecret()
  assert.match(a, /^[a-f0-9]{64}$/)
  assert.notEqual(a, s)
  assert.throws(() => widgetConfig('file1', 'one', a, a))
  assert.deepEqual(JSON.parse(widgetConfig('file1', 'one', a, s)), { FILE_ID: 'file1', TRIP_ID: 'one', ADMIN_SECRET: a, SECRET: s })
  assert.deepEqual(JSON.parse(phoneConfig(url, s)), { url, secret: s })
  assert.ok(!driveSource.includes(a) && !phoneSource.includes(s))
  for (const bad of ['http://script.google.com/macros/s/x/exec', 'https://script.google.com.evil/macros/s/x/exec', url + '?key=a', url + '#extra', 'https://script.google.com/macros/s/x/dev']) {
    assert.equal(validWidgetUrl(bad), false)
    assert.throws(() => phoneConfig(bad, s))
  }
})
test('admin can switch, phone can read selected itinerary only; file and credentials cannot be overridden', () => {
  const d = createDrive()
  assert.deepEqual(d.call('wrong'), { error: 'denied' })
  assert.deepEqual(d.call({ action: 'select', secret, fileId: 'file1', tripId: 'two' }), { error: 'denied' })
  assert.deepEqual(d.call({ action: 'select', secret: admin, fileId: 'other', tripId: 'two' }), { error: 'file' })
  assert.deepEqual(d.counts(), [0, 0, 0])
  assert.deepEqual(d.call({ action: 'status', secret: admin, fileId: 'file1' }), { ok: true, trip: { id: 'one', name: 'one', updated: 5, stopCount: 1 } })
  assert.equal(d.call(secret).name, 'one')
  assert.deepEqual(d.call({ action: 'select', secret: admin, fileId: 'file1', tripId: 'deleted' }), { error: 'removed' })
  assert.equal(JSON.parse(d.props.WIDGET_CONFIG).TRIP_ID, 'one')
  assert.equal(d.call({ action: 'select', secret: admin, fileId: 'file1', tripId: 'two' }).trip.id, 'two')
  const snapshot = d.call(secret)
  assert.equal(snapshot.name, 'two')
  assert.deepEqual(snapshot.stops, [{ day: 0, time: '09:00', title: 'Next stop' }])
  assert(!JSON.stringify(snapshot).includes(admin))
  assert(!JSON.stringify(snapshot).includes('private'))
  assert.deepEqual(d.counts(), [5, 1, 2])
})
test('legacy installations still read the configured trip, and cannot switch without admin key', () => {
  const d = createDrive(true)
  assert.equal(d.call(secret).name, 'one')
  assert.deepEqual(d.call({ action: 'select', secret: admin, fileId: 'file1', tripId: 'two' }), { error: 'denied' })
})
test('browser connection and switch verify response, use POST only and no credentials in URL', async () => {
  const d = createDrive()
  const old = globalThis.fetch
  try {
    globalThis.fetch = async (target, init) => {
      assert.equal(target, url)
      assert.equal(init.method, 'POST')
      assert.equal(init.credentials, 'omit')
      assert.equal(init.headers['Content-Type'], 'text/plain;charset=utf-8')
      return Response.json(d.call(init.body))
    }
    assert.equal((await widgetRequest(url, admin, 'file1')).id, 'one')
    assert.equal(await testPhoneConnection(url, secret), 'one')
    assert.equal((await widgetRequest(url, admin, 'file1', 'two')).id, 'two')
    assert.equal(await testPhoneConnection(url, secret), 'two')
    await assert.rejects(widgetRequest(url, secret, 'file1'), /管理密鑰/)
    await assert.rejects(widgetRequest(url, admin, 'file2'), /檔案不相符/)
    globalThis.fetch = async () => Response.json({ ok: true, trip: { id: 'one', name: 'one', updated: 5, stopCount: 0 } })
    await assert.rejects(widgetRequest(url, admin, 'file1', 'two'), /無法確認/)
    globalThis.fetch = async () => new Response('login')
    await assert.rejects(widgetRequest(url, admin, 'file1'), /格式/)
  } finally { globalThis.fetch = old }
})
test('phone script and Apps Script source are exactly the bundled copies', () => {
  assert.equal(driveSource, readFileSync('widget/Drive.gs', 'utf8'))
  assert.equal(phoneSource, readFileSync('widget/TabiLog.js', 'utf8'))
})

const localTrip = (id, time = '09:00') => {
  const t = sample(id)
  t.meta.name = '同名旅程'
  t.meta.startDate = '2099-12-29'
  t.plan[0].custom.title = '車站 ' + id
  t.plan[0].custom.place = '車站地址'
  t.plan[0].time = time
  t.plan.push({ ...t.plan[0], skipped: true, custom: { title: 'skipped' } })
  return t
}

test('phone copies contain only visible itinerary fields and default to a single trip', () => {
  const one = localTrip('one')
  const packet = JSON.parse(phonePacket(one))
  assert.equal(packet.active, 'one')
  assert.equal(packet.trips.length, 1)
  assert.deepEqual(packet.trips[0].stops, [{ title: '車站 one', place: '車站地址', day: 0, time: '09:00' }])
  assert.doesNotMatch(JSON.stringify(packet), /private|actual|skipped|checks|secret|note|500/)
  assert.equal(JSON.parse(phonePacket(one, [one, localTrip('two')])).trips.length, 2)
  assert.throws(() => phonePacket({ ...one, plan: [] }))
  const late = phoneTrip(localTrip('night', '25:10'))
  assert.equal(nextStop(late, new Date(2099, 11, 30).getTime()).date.getHours(), 1)
  assert.equal(nextStop(late, new Date(2099, 11, 30, 2).getTime()), undefined)
})

// Execute the real phone script with Scriptable's UI, file, clipboard and URL APIs stubbed.
function phone() {
  let disk, widget, requests = 0
  const secrets = new Map()
  async function run({ app = true, packet, actions = [], family = 'medium', input } = {}) {
    widget = null
    const labels = []
    class Stack {
      children = []
      addText(value) { labels.push(value); return {} }
      addSpacer() {}
      layoutVertically() {}
      addStack() { const s = new Stack(); this.children.push(s); return s }
      presentMedium() {}
    }
    class Menu {
      items = []
      addAction(v) { this.items.push(v) }
      addDestructiveAction(v) { this.addAction(v) }
      addCancelAction() {}
      addSecureTextField() {}
      textFieldValue() { return input }
      presentAlert() {
        const action = actions.shift()
        if (action === 'cancel') return -1
        const i = this.items.findIndex(s => s.includes(action))
        assert.notEqual(i, -1, String(action) + ' missing from ' + this.items)
        return i
      }
      presentSheet() { return this.presentAlert() }
    }
    const context = {
      args: { queryParameters: packet !== undefined ? { action: 'import' } : {} },
      config: { runsInApp: app, widgetFamily: family },
      FileManager: { local: () => ({
        libraryDirectory: () => '/library', joinPath: (dir, file) => dir + '/' + file,
        fileExists: () => !!disk, readString: () => disk, writeString: (_, v) => { disk = v },
      }) },
      Keychain: { contains: k => secrets.has(k), get: k => secrets.get(k), set: (k, v) => secrets.set(k, v), remove: k => secrets.delete(k) },
      Pasteboard: { pasteString: () => { assert.ok(app); return packet } },
      URLScheme: { forRunningScript: () => 'scriptable:///picker' },
      ListWidget: Stack, Alert: Menu, Font: { mediumSystemFont() {} }, Color: class { static dynamic() {} },
      Request: class {
        async loadJSON() { requests++; return { name: '雲端旅行', start: '2099-10-01', stops: [] } }
      },
      Script: { setWidget: w => { widget = w }, complete() {} },
    }
    await vm.runInNewContext('(async () => {\n' + phoneSource + '\n})()', context)
    return { widget, labels, requests, book: disk ? JSON.parse(disk) : null }
  }
  return { run }
}

test('iPhone chooses among offline copies, updates by ID, preserves selection on cancellation and removes a copy', async () => {
  const { run } = phone()
  const one = localTrip('one'), two = localTrip('two')
  two.meta.startDate = '2099-12-31'
  const packet = phonePacket(one, [two])
  const first = await run({ packet, actions: ['加入並顯示'] })
  assert.equal(first.book.active, 'one')
  assert.ok(first.labels.includes('車站 one'))
  assert.equal(first.widget.children[0].url, 'scriptable:///picker')
  assert.match(first.widget.children[1].url, /^https:\/\/www.google.com\/maps/)
  await run({ actions: ['2099-12-31'] })
  const medium = await run({ app: false })
  assert.ok(medium.labels.includes('車站 two'))
  assert.equal(medium.requests, 0)
  const small = await run({ app: false, family: 'small' })
  assert.equal(small.widget.url, 'scriptable:///picker')
  assert.equal(small.widget.children[1].url, undefined)
  assert.equal((await run({ packet, actions: ['cancel'] })).book.active, 'two')
  assert.equal((await run({ packet: '{}', actions: ['好'] })).book.active, 'two')
  assert.equal((await run({ actions: ['cancel'] })).book.active, 'two')
  one.plan[0].custom.title = '新地點'
  const update = await run({ packet: phonePacket(one), actions: ['加入並顯示'] })
  assert.equal(update.book.trips.length, 2)
  assert.ok(update.labels.includes('新地點'))
  const remove = await run({ actions: ['移除手機副本', '2099-12-29'] })
  assert.equal(remove.book.active, 'two')
  assert.equal(remove.book.trips.length, 1)
})

test('phone keeps cloud credentials separate and can switch back after local import', async () => {
  const { run } = phone()
  const cloud = await run({ actions: ['設定 Google Drive', '儲存並使用雲端旅程'], input: phoneConfig(url, secret) })
  assert.ok(cloud.labels.includes('雲端旅行'))
  const local = await run({ packet: phonePacket(localTrip('one')), actions: ['加入並顯示'] })
  assert.ok(!JSON.stringify(local.book).includes(secret))
  assert.equal(local.requests, 1)
  const back = await run({ actions: ['使用雲端旅程'] })
  assert.ok(back.labels.includes('雲端旅行'))
  assert.equal(back.requests, 2)
})
