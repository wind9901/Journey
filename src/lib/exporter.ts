import type { Mode, Option, Trip } from './types'
import { dayCount, dayDate, dayRoutes, fmtShort, modeOf, rows } from './derive'

const strip = (o: Option) => { const { id: _id, ...rest } = o; return rest }

export function exportJson(trip: Trip) {
  const c = trip.content, byId = new Map(c.items.map(i => [i.id, i]))
  const n = dayCount(trip)
  const places: Record<string, unknown>[] = Object.entries(c.places).map(([id, p]) => ({ id, name: p.label, query: p.query ?? '', lat: p.lat, lng: p.lon }))
  const items: Record<string, unknown>[] = []
  for (const e of trip.plan) {
    if (e.custom) {
      const cu = e.custom
      let place: string | undefined
      if (cu.lat != null && cu.lon != null) {
        place = 'custom-' + e.id
        places.push({ id: place, name: cu.place || cu.title, query: cu.place || cu.title, lat: cu.lat, lng: cu.lon })
      }
      const cost = e.actual != null ? { amount: e.actual, per: e.actualPer ?? 'group', note: '自訂費用' } : { amount: cu.cost, per: 'person' }
      items.push({
        day: e.day + 1, time: e.time ?? '12:00', kind: cu.kind, title: cu.title, ...(place ? { place } : {}), ...(e.skipped ? { optional: true } : {}),
        options: [{ name: cu.place || cu.title, summary: cu.detail, cost, ...(e.note ? { details: ['備註：' + e.note] } : {}), ...(place ? { place } : {}) }],
      })
      continue
    }
    const it = e.ref ? byId.get(e.ref) : undefined
    if (!it) continue
    const cur = modeOf(trip, e.day)
    const other: Mode = cur === 'car' ? 'transit' : 'car'
    const pool = [...it.options, ...(e.extra ?? [])]
    const modes: (Mode | 'any')[] = it.options.some(o => o.mode) ? [cur, other] : ['any']
    const order: string[] = []
    for (const m of modes) {
      const list = m === 'any' ? pool : pool.filter(o => !o.mode || o.mode === m)
      const id = e.sel[m] && list.some(o => o.id === e.sel[m]) ? e.sel[m]! : list[0]?.id
      if (id && !order.includes(id)) order.push(id)
    }
    const selIds = new Set(order)
    const byOid = new Map(pool.map(o => [o.id, o]))
    const opts = [...order.map(i => byOid.get(i)!), ...pool.filter(o => !selIds.has(o.id))].map(o => {
      const x = strip(o)
      if (selIds.has(o.id)) {
        if (e.actual != null) x.cost = { amount: e.actual, per: e.actualPer ?? 'group', note: '自訂費用' }
        if (e.time) x.time = e.time
        if (e.note) x.details = [...(x.details ?? []), '備註：' + e.note]
      }
      return x
    })
    const { id: _i, options: _o, day: _d, optional: _op, ...rest } = it
    items.push({ ...rest, day: e.day + 1, ...(e.skipped ? { optional: true } : {}), options: opts })
  }
  const days = Array.from({ length: n }, (_, i) => {
    const d = c.days[i] ?? { title: '', tips: [] }
    const ed = trip.dayEdits[i] ?? {}
    const date = dayDate(trip.meta.startDate, i)
    return {
      date: date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : '',
      title: ed.title ?? d.title, night: ed.night ?? d.night ?? '', sunrise: d.sunrise ?? '', sunset: d.sunset ?? '', tips: d.tips,
    }
  })
  const checklist = [...c.checklist.filter(x => !(trip.hiddenChecks ?? []).includes(x.id)).map(x => ({ label: x.label, due: x.due ?? '' })), ...trip.extraChecks.map(x => ({ label: x.label, due: '' }))]
  return JSON.stringify({
    title: trip.meta.name, currency: c.currency, ...(c.cover ? { cover: c.cover } : {}),
    days, places, items, checklist, meta: trip.meta, people: trip.people, mode: trip.mode, dayModes: trip.dayModes,
  }, null, 2)
}

const x = (s: string) => s.replace(/[<>&'"]/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[ch]!))

export function exportKml(trip: Trip) {
  const routes = dayRoutes(trip), all = rows(trip)
  const folders = routes.map((pts, i) => {
    const d = dayDate(trip.meta.startDate, i)
    const title = trip.dayEdits[i]?.title ?? trip.content.days[i]?.title ?? ''
    const marks = pts.filter(p => p.n).map(p => {
      const r = all.find(r => r.entry.id === p.rowId)
      const name = `${p.n}. ${r?.name ?? p.place.label}`
      const desc = r ? `${r.time} ${r.title}` : ''
      return `      <Placemark><name>${x(name)}</name><description>${x(desc)}</description><styleUrl>#d${i % 6}</styleUrl><Point><coordinates>${p.place.lon},${p.place.lat},0</coordinates></Point></Placemark>`
    }).join('\n')
    const line = pts.length > 1 ? `      <Placemark><name>Day ${i + 1} 路線</name><styleUrl>#l${i % 6}</styleUrl><LineString><tessellate>1</tessellate><coordinates>${pts.map(p => `${p.place.lon},${p.place.lat},0`).join(' ')}</coordinates></LineString></Placemark>` : ''
    return `    <Folder><name>${x(`Day ${i + 1} ${fmtShort(d)} ${title}`.trim())}</name>\n${marks}\n${line}\n    </Folder>`
  }).join('\n')
  const cols = ['ff504030', 'ffb5803f', 'ffa65a7a', 'ff768a2f', 'ff3f67b5', 'ff6a3f9a']
  const styles = cols.map((c, i) => `    <Style id="d${i}"><IconStyle><color>${c}</color></IconStyle></Style><Style id="l${i}"><LineStyle><color>${c}</color><width>4</width></LineStyle></Style>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${x(trip.meta.name || '行程')}</name>
${styles}
${folders}
  </Document>
</kml>`
}

export function fileBase(trip: Trip) {
  return (trip.meta.name || 'trip').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40)
}
