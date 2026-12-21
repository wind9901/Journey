// Google Apps Script. Keep secrets and both IDs in Script Properties.
function doPost(e) {
  const props = PropertiesService.getScriptProperties().getProperties()
  const json = value => ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON)
  if (!props.SECRET || props.SECRET.length < 32 || e.postData.contents !== props.SECRET) return json({ error: 'denied' })
  const file = DriveApp.getFileById(props.FILE_ID)
  if (file.isTrashed()) return json({ error: 'removed' })
  const data = JSON.parse(file.getBlob().getDataAsString())
  if (data.app !== 'trip-notes' || data.v !== 2) return json({ error: 'format' })
  const trip = data.trips.find(t => t.id === props.TRIP_ID)
  if (!trip || data.deleted[trip.id] >= trip.updatedAt) return json({ error: 'removed' })
  return json(project(trip))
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
