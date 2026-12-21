import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true, hmr: { port: 0 }, ws: false }, optimizeDeps: { noDiscovery: true } })
after(() => server.close())
const { widgetConfig, phoneConfig, newWidgetSecret, validWidgetUrl, widgetRequest, testPhoneConnection, driveSource, phoneSource } =
  await server.ssrLoadModule('/src/lib/widget.ts')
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
