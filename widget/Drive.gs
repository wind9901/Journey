// Google Apps Script. Secrets and IDs live in private Script Properties.
function doPost(e) {
  const json = value => ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON)
  const body = e && e.postData && e.postData.contents
  if (typeof body !== 'string' || body.length > 4096) return json({ error: 'denied' })
  let request = null
  if (body.startsWith('{')) {
    try { request = JSON.parse(body) } catch (_) { return json({ error: 'denied' }) }
    if (!request || !['status', 'select'].includes(request.action)) return json({ error: 'denied' })
  }

  const store = PropertiesService.getScriptProperties()
  let lock
  try {
    const props = store.getProperties()
    // Keep old installations working with their original three properties.
    const config = props.WIDGET_CONFIG ? JSON.parse(props.WIDGET_CONFIG) : props
    if (request) {
      if (!secureEqual(request.secret, config.ADMIN_SECRET)) return json({ error: 'denied' })
      if (request.fileId !== config.FILE_ID) return json({ error: 'file' })
      if (request.action === 'select') {
        lock = LockService.getScriptLock()
        if (!lock.tryLock(5000)) { lock = null; return json({ error: 'busy' }) }
        // Never overwrite a configuration changed while acquiring the lock.
        if (store.getProperty('WIDGET_CONFIG') !== props.WIDGET_CONFIG) return json({ error: 'busy' })
      }
    } else if (!secureEqual(body, config.SECRET)) return json({ error: 'denied' })
    // The caller can never choose a different Drive file.
    const file = DriveApp.getFileById(config.FILE_ID)
    if (file.isTrashed()) return json({ error: 'removed' })
    const data = JSON.parse(file.getBlob().getDataAsString())
    if (data.app !== 'trip-notes' || data.v !== 2 || !Array.isArray(data.trips) || !data.deleted)
      return json({ error: 'format' })
    const id = request && request.action === 'select' ? request.tripId : config.TRIP_ID
    if (typeof id !== 'string') return json({ error: 'removed' })
    const trip = data.trips.find(t => t && t.id === id)
    if (!trip || data.deleted[id] >= trip.updatedAt) return json({ error: 'removed' })
    const snapshot = project(trip)
    if (!request) return json(snapshot)
    if (request.action === 'select') store.setProperty('WIDGET_CONFIG', JSON.stringify({ ...config, TRIP_ID: id }))
    return json({ ok: true, trip: { id, name: snapshot.name, updated: snapshot.updated, stopCount: snapshot.stops.length } })
  } catch (_) {
    // Do not echo request data, Drive paths or credentials in error responses.
    return json({ error: 'unavailable' })
  } finally {
    if (lock) lock.releaseLock()
  }
}

function secureEqual(provided, expected) {
  if (typeof expected !== 'string' || expected.length < 32 || typeof provided !== 'string' || provided.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < expected.length; i++) diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i)
  return diff === 0
}

// Only expose the selected itinerary, without notes, costs or credentials.
function project(trip) {
  const items = new Map(trip.content.items.map(i => [i.id, i]))
  const stops = []
  for (const entry of trip.plan) {
    if (entry.skipped) continue
    const mode = (trip.dayModes || [])[entry.day] || trip.mode
    const item = items.get(entry.ref)
    if (entry.custom) {
      stops.push({ day: entry.day, time: entry.time || '12:00', title: entry.custom.title, place: entry.custom.place })
      continue
    }
    if (!item || (item.modes && !item.modes.includes(mode))) continue
    const key = item.options.some(o => o.mode) ? mode : 'any'
    const options = item.options.filter(o => !o.mode || o.mode === mode).concat(entry.extra || [])
    const option = options.find(o => o.id === entry.sel[key]) || options[0] || {}
    const place = trip.content.places[option.place || item.place || item.to]
    const time = entry.time || option.time || (mode === 'transit' && item.timeTransit) || item.time || '12:00'
    stops.push({ day: entry.day, time, title: option.name || item.title, place: place && (place.query || place.label) })
  }
  stops.sort((a, b) => a.day - b.day || a.time.localeCompare(b.time))
  return { name: trip.meta.name, start: trip.meta.startDate, updated: trip.updatedAt, stops }
}
