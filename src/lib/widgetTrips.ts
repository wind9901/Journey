import { rows } from './derive'
import type { Trip } from './types'

// A phone copy contains only visible stops. Never copy the original Trip or Drive credentials.
export function phoneTrip(trip: Trip) {
  const stops = rows(trip).filter(r => !r.skipped).map(r => {
    const place = r.place ?? (r.item?.to ? trip.content.places[r.item.to] : undefined)
    return {
      day: r.day, time: r.time, title: r.opt?.name || r.title,
      place: r.entry.custom?.place || place?.query || place?.label || '',
    }
  })
  return { id: trip.id, name: trip.meta.name, start: trip.meta.startDate, updated: trip.updatedAt, stops }
}

export function phonePacket(selected: Trip, others: Trip[] = []) {
  const trips = [selected, ...others.filter(t => t.id !== selected.id)].map(phoneTrip)
  if (trips.some(t => !t.start || !t.stops.length)) throw Error('請先設定出發日期，並加入至少一站。')
  return JSON.stringify({ format: 'tabilog-widget', version: 1, active: selected.id, trips })
}

// Parse local midnight first so after-midnight train times like 25:10 also work.
export function nextStop(trip: ReturnType<typeof phoneTrip>, now = Date.now()) {
  return trip.stops.map(stop => {
    const date = new Date(trip.start + 'T00:00:00')
    const [hours, minutes] = stop.time.split(':').map(Number)
    date.setDate(date.getDate() + stop.day)
    date.setHours(hours, minutes)
    return { ...stop, date }
  }).filter(stop => stop.date.getTime() + 60000 > now)
    .sort((a, b) => +a.date - +b.date)[0]
}
