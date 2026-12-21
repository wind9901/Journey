import 'fake-indexeddb/auto'
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { createServer } from 'vite'

const storage = new Map()
globalThis.localStorage = {
  getItem: k => storage.get(k) ?? null,
  setItem: (k, v) => storage.set(k, v),
  removeItem: k => storage.delete(k),
}
const server = await createServer({ server: { middlewareMode: true, hmr: { port: 0 }, ws: false }, optimizeDeps: { noDiscovery: true } })
after(() => server.close())
const lib = name => server.ssrLoadModule('/src/lib/' + name + '.ts')
const { useStore, validTrip, ready } = await lib('store')
await ready
const { merge, useSync, displaced } = await lib('sync')
const { costs, rows } = await lib('derive')
const { schedule } = await lib('routes')
const { library, Library, pendingCount } = await lib('library')
const trip = useStore.getState().trips[0]

test('sample round trip and malformed backup options', () => {
  assert.ok(validTrip(JSON.parse(JSON.stringify(trip))))
  const copy = structuredClone(trip)
  copy.plan[0].extra = [{ id: 'a', name: 'test', links: [{ url: 'javascript:bad' }] }]
  assert.equal(validTrip(copy), false)
  assert.equal(validTrip({ ...trip, checks: null }), false)
})
test('newest edit survives an older deletion, equal deletion wins', () => {
  const a = { trips: [{ ...trip, updatedAt: 4 }], deleted: {} }
  const b = { trips: [trip], deleted: { [trip.id]: 3 } }
  assert.deepEqual(merge(a, b), merge(b, a))
  assert.equal(merge(a, b).trips.length, 1)
  b.deleted[trip.id] = 4
  assert.equal(merge(a, b).trips.length, 0)
})
test('group cost rounds once', () => {
  const entry = { ...rows(trip)[0].entry, actual: 100, actualPer: 'group', skipped: false }
  assert.equal(costs({ ...trip, people: 3, plan: [entry] }).total, 100)
})
test('missed fixed train retains its departure', () => {
  const estimates = schedule([
    { kind: 'meal', time: '09:00', entry: { id: 'a', stay: 60 } },
    { kind: 'transport', mode: 'transit', time: '09:30', entry: { id: 'b', fixed: { dep: '09:30', arr: '10:45' } } },
  ], {})
  assert.equal(estimates.b.miss, 30)
  assert.equal(estimates.b.estStart, undefined)
  assert.equal(estimates.b.estArrive, '10:45')
})
test('Drive widget matches visible itinerary and omits notes', () => {
  const project = vm.runInNewContext(readFileSync('widget/Drive.gs', 'utf8') + '\nproject')
  const stops = JSON.parse(JSON.stringify(project(trip))).stops
  assert.deepEqual(stops.map(s => [s.day, s.time, s.title]), rows(trip).filter(r => !r.skipped).map(r => [r.day, r.time, r.opt?.name ?? r.title]))
  assert.ok(stops.every(s => !('note' in s)))
})
test('Drive refetches changed versions, saves recovery and refuses invalid data', async () => {
  storage.set('trip-notes-gclient', 'test')
  storage.set('trip-notes-gtoken', JSON.stringify({ token: 'test', exp: Date.now() + 3600000 }))
  let version = 0, writes = 0, reads = 0
  const remote = { app: 'trip-notes', v: 2, trips: [], deleted: {} }
  globalThis.fetch = async (url, init) => {
    if (init.method === 'PATCH') { writes++; return Response.json({}) }
    if (url.includes('alt=media')) { reads++; return Response.json(remote) }
    return Response.json({ files: [{ id: 'drive', version: String(Math.min(2, ++version)) }] })
  }
  const sync = useSync.getState().syncNow
  await sync()
  assert.equal(reads, 2)
  assert.equal(writes, 1)
  remote.trips = [{ ...trip, updatedAt: 100 }]
  await sync()
  assert.equal((await library.revisions.toArray())[0].trip.updatedAt, 1)
  remote.trips = [null]
  await sync()
  assert.equal(useSync.getState().status, 'error')
  assert.equal(writes, 1)
  assert.equal(useStore.getState().trips[0].updatedAt, 100)
})

test('cascade respects selected transport, confirmations and skipped transit', async () => {
  const { stopsCascade } = await lib('routes')
  const row = { entry: {}, kind: 'transport', mode: 'car', opt: { mode: 'transit' } }
  assert.equal(stopsCascade(row), true)
  assert.equal(stopsCascade({ ...row, skipped: true }), false)
  assert.equal(stopsCascade({ ...row, kind: 'meal', entry: { confirmed: true } }), true)
})

test('worker handles offline hash navigation and ignores Google requests', async () => {
  const listeners = {}
  const scope = 'https://example.org/Journey/'
  vm.runInNewContext(readFileSync('scripts/worker.js', 'utf8'), {
    URL, version: 'test', files: ['index.html'],
    self: { registration: { scope }, addEventListener: (name, fn) => { listeners[name] = fn } },
    caches: { open: async () => ({ match: key => key }) },
  })
  const load = url => {
    let response
    listeners.fetch({ request: { url, method: 'GET', mode: 'navigate' }, respondWith: r => { response = r } })
    return response
  }
  assert.equal(await load(scope + '?start=1#/trip/sample-doto'), scope + 'index.html')
  assert.equal(load('https://www.googleapis.com/drive/v3/files'), undefined)
})

test('full backup keeps plan edits and checks and rejects mixed or unsupported data', async () => {
  const { exportLibrary, parseBackup } = await lib('backup')
  const source = JSON.parse(JSON.stringify(trip))
  source.plan[0].note = '保留備註'
  source.checks.test = true
  source.plan[1].fixed = { dep: '09:10', arr: '09:30', label: 'Express' }
  const data = exportLibrary([source])
  assert.deepEqual(parseBackup(data), [source])
  assert.deepEqual(parseBackup(JSON.stringify({ format: 'tabilog-backup', version: 1, trip: source })), [source])
  assert.deepEqual(parseBackup(JSON.stringify({ app: 'trip-notes', v: 2, trips: [source] })), [source])
  const raw = JSON.parse(data)
  assert.throws(() => parseBackup(JSON.stringify({ ...raw, version: 2 })))
  for (const bad of [source, null, { ...source, id: 'bad', extraChecks: undefined },
    { ...source, id: 'bad', content: { ...source.content, days: [null] } }]) {
    assert.throws(() => parseBackup(JSON.stringify({ ...raw, trips: [source, bad] })))
  }
})

test('migration is transactional, idempotent and rejects stale writes', async t => {
  const db = new Library('test-migration')
  t.after(() => db.delete())
  const before = { trips: [trip], deleted: { old: 42 } }
  await assert.rejects(db.initialize(() => ({ ...before, trips: [trip, trip] })))
  assert.equal(await db.info.count(), 0)
  assert.equal(await db.trips.count(), 0)
  const { index } = await db.initialize(() => before)
  const after = { trips: [{ ...trip, updatedAt: 7 }], deleted: before.deleted }
  const generation = await db.save(index.generation, before, after, 'edit')
  await assert.rejects(db.save(index.generation, before, before, 'edit'), /其他分頁/)
  await assert.rejects(db.save(generation, after, { trips: [null], deleted: {} }, 'edit'))
  db.close()
  await db.open()
  const stored = await db.initialize(() => assert.fail('legacy was replayed'))
  assert.deepEqual(stored.trips, after.trips)
  assert.equal(stored.index.deleted.old, 42)
  assert.equal(pendingCount(after, stored.index.baseline), 2)
  assert.equal(await db.acknowledge(index.generation, before, 9), false)
  assert.equal(await db.acknowledge(generation, after, 10), true)
  assert.equal(pendingCount(after, (await db.info.get('library')).baseline), 0)
})

test('version retention, edit grouping and 30 day trash expiry are independent', async t => {
  const db = new Library('test-history')
  t.after(() => db.delete())
  const before = { trips: [trip], deleted: {} }
  const after = { trips: [], deleted: { [trip.id]: 11 } }
  await db.initialize(() => before)
  await db.archive(trip, 'edit')
  await db.archive(trip, 'edit')
  assert.equal(await db.revisions.count(), 1)
  for (let i = 0; i < 21; i++) await db.snapshot({ ...trip, updatedAt: i + 1 }, 'manual')
  await db.save(1, before, after, 'trash')
  await db.archive(trip, 'trash', Date.now() - 31 * 86400000)
  const { trips } = await db.initialize(() => assert.fail())
  assert.deepEqual(trips, [])
  const list = await db.revisions.toArray()
  assert.equal(list.length, 21)
  assert.equal(list[0].trip.updatedAt, 2)
  assert.equal(list.at(-1).reason, 'trash')
  assert.deepEqual(list.at(-1).trip, trip)
})

test('concurrent and equal-time Drive edits are recoverable, unchanged baseline is ignored', () => {
  const a = { trips: [{ ...trip, updatedAt: 200 }], deleted: {} }
  const b = { trips: [{ ...trip, updatedAt: 100, people: 10 }], deleted: {} }
  assert.deepEqual(displaced(b, merge(a, b), { [trip.id]: 100 }), [])
  assert.deepEqual(displaced(b, merge(a, b), { [trip.id]: 50 }), b.trips)
  b.trips[0].updatedAt = 200
  assert.deepEqual(displaced(b, merge(a, b), {}), b.trips)
})

test('after a menu selection only synthetic replay is suppressed', async () => {
  const { swallowNextClick } = await lib('ghost')
  const doc = globalThis.document = new EventTarget()
  const click = detail => doc.dispatchEvent(Object.assign(new Event('click', { cancelable: true }), { detail }))
  try {
    swallowNextClick()
    assert.equal(click(1), false)
    swallowNextClick()
    doc.dispatchEvent(new Event('pointerdown'))
    assert.equal(click(1), true)
    swallowNextClick()
    assert.equal(click(0), true)
  } finally { delete globalThis.document }
})
