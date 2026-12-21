import Dexie, { type Table } from 'dexie'
import type { Trip } from './types'
import { validDeleted, validTrip, validTrips } from './schema'

export interface Data { trips: Trip[]; deleted: Record<string, number> }
export type Reason = 'edit' | 'import' | 'reset' | 'sync' | 'trash' | 'manual' | 'conflict'
export interface Revision { key?: number; id: string; at: number; reason: Reason; trip: Trip }
interface Index {
  key: 'library'
  generation: number
  ids: string[]
  deleted: Data['deleted']
  lastSync: number | null
  // Last acknowledged version per trip. Negative values represent deletions.
  baseline: Record<string, number>
}
export const versions = ({ trips, deleted }: Data) => ({
  ...Object.fromEntries(Object.entries(deleted).map(([id, time]) => [id, -time])),
  ...Object.fromEntries(trips.map(t => [t.id, t.updatedAt])),
})
export function pendingCount(data: Data, base: Index['baseline']) {
  return Object.entries(versions(data)).filter(([id, time]) => base[id] !== time).length
}

const lifetime = 30 * 86400000
export class Library extends Dexie {
  trips!: Table<Trip, string>
  info!: Table<Index, string>
  revisions!: Table<Revision, number>

  constructor(name = 'tabilog-library') {
    super(name)
    this.version(1).stores({ trips: 'id', info: 'key', revisions: '++key,id,at' })
  }

  // A failed read-back aborts the whole transaction, including the migration marker.
  initialize(seed: () => Data) {
    return this.transaction('rw', this.info, this.trips, this.revisions, async () => {
      let index = await this.info.get('library')
      let original: Data | undefined
      if (!index) {
        if (await this.trips.count()) throw Error('缺少旅程索引')
        original = seed()
        if (!validTrips(original.trips) || !validDeleted(original.deleted)) throw Error('原始旅程格式異常')
        index = { key: 'library', ids: original.trips.map(t => t.id), deleted: original.deleted,
          generation: 1, baseline: {}, lastSync: null }
        await this.trips.bulkAdd(original.trips)
        await this.info.add(index)
      }
      const trips = await this.trips.bulkGet(index.ids)
      if (!validTrips(trips) || trips.length !== await this.trips.count() || !validDeleted(index.deleted)
        || (original && JSON.stringify(trips) !== JSON.stringify(original.trips))) throw Error('旅程驗證失敗')
      await this.revisions.where('at').below(Date.now() - lifetime).and(r => r.reason === 'trash').delete()
      return { trips, index }
    })
  }

  async archive(trip: Trip, reason: Reason, at = Date.now()) {
    const byId = () => this.revisions.where('id').equals(trip.id)
    const latest = await byId().reverse().first()
    if (reason === 'edit' && latest?.reason === 'edit' && at - latest.at < 10 * 60000) return
    if (reason === 'conflict' && latest?.reason === reason && JSON.stringify(latest.trip) === JSON.stringify(trip)) return
    await this.revisions.add({ id: trip.id, trip, at, reason })
    if (reason !== 'trash' && await byId().count() > 20) {
      const expired = await byId().reverse().and(r => r.reason !== 'trash').offset(20).primaryKeys()
      await this.revisions.bulkDelete(expired)
    }
  }

  // Serialise edits with their undo record and queue metadata. A stale tab cannot overwrite newer rows.
  save(generation: number, before: Data, after: Data, reason: Reason) {
    return this.transaction('rw', this.info, this.trips, this.revisions, async () => {
      const index = await this.info.get('library')
      if (!index || index.generation !== generation) throw Error('其他分頁已更新旅程，請先備份再重新整理。')
      const prev = new Map(before.trips.map(t => [t.id, t]))
      const next = new Map(after.trips.map(t => [t.id, t]))
      const changed = after.trips.filter(t => prev.get(t.id) !== t)
      if (next.size !== after.trips.length || !changed.every(validTrip) || !validDeleted(after.deleted))
        throw Error('旅程格式異常，已保留上次儲存的版本。')
      for (const old of before.trips) {
        if (old === next.get(old.id)) continue
        const removed = !next.has(old.id)
        await this.archive(old, removed ? 'trash' : reason)
        if (removed) await this.trips.delete(old.id)
      }
      await this.trips.bulkPut(changed)
      index.generation++
      index.ids = [...next.keys()]
      index.deleted = after.deleted
      await this.info.put(index)
      return index.generation
    })
  }

  acknowledge(generation: number, data: Data, lastSync: number) {
    return this.transaction('rw', this.info, async () => {
      const index = await this.info.get('library')
      if (!index || index.generation !== generation) return false
      await this.info.put({ ...index, lastSync, baseline: versions(data) })
      return true
    })
  }

  snapshot(trip: Trip, reason: 'manual' | 'conflict') {
    return this.transaction('rw', this.revisions, () => this.archive(trip, reason))
  }
}
export const library = new Library()
