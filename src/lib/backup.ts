import type { Trip } from './types'
import { validTrips } from './schema'

export function exportLibrary(trips: Trip[]) {
  if (!validTrips(trips)) throw Error('有旅程格式異常，請先檢查資料。')
  return JSON.stringify({ format: 'tabilog-library', version: 1, savedAt: new Date().toISOString(), trips }, null, 2)
}

// Restore only active trips, never apply another device's deletion log or sync credentials.
export function parseBackup(text: string): Trip[] {
  const data = JSON.parse(text)
  const trips: unknown = data?.format === 'tabilog-library' && data.version === 1 ? data.trips
    : data?.format === 'tabilog-backup' && data.version === 1 ? [data.trip]
    : data?.v === 2 && (data.app === 'trip-notes' || (!data.app && data.deleted)) ? data.trips : null
  if (!validTrips(trips) || !trips.length) throw Error('備份格式不符、版本不支援，或沒有可還原的旅程。')
  return trips
}
