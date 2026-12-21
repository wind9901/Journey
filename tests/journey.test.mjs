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
const server = await createServer({ server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true } })
after(() => server.close())
const lib = name => server.ssrLoadModule('/src/lib/' + name + '.ts')
const { useStore, validTrip } = await lib('store')
const { merge, useSync } = await lib('sync')
const { costs, rows } = await lib('derive')
const { schedule } = await lib('routes')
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
  assert.equal(JSON.parse(storage.get('trip-notes-recovery'))[0].updatedAt, 1)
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
