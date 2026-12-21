import { z } from 'zod'
import type { Trip } from './types'

// Validate without re-serializing through Zod. Keep unknown fields when reading older exports.
const str = z.string()
const id = str.min(1).refine(s => !(s in Object.prototype))
const time = str.regex(/^[0-2]\d:[0-5]\d$/)
const stamp = z.int().nonnegative()
const mode = z.enum(['car', 'transit'])
const transport = z.enum(['car', 'transit', 'both'])
const kind = z.enum(['transport', 'hotel', 'meal', 'sight'])
const per = z.enum(['person', 'group'])
const web = str.regex(/^https?:\/\/[^\s]+$/i)
const day = z.int().min(0).max(29)
const opt = str.optional()
const check = z.object({ id, label: str, due: opt })
const option = z.object({
  icon: z.enum(['train', 'bus', 'car', 'plane', 'taxi', 'walk']).optional(),
  rental: z.enum(['pickup', 'dropoff']).optional(),
  id, name: str, summary: str, short: opt, sub: opt, mode: mode.optional(), time: time.optional(),
  arrive: time.optional(), duration: opt, details: str.array().optional(), hours: opt, shop: opt,
  status: z.object({ label: str, tone: z.enum(['ok','warn','bad','info','off']) }).optional(),
  rating: z.object({ source: str, score: str }).optional(),
  cost: z.object({ amount: z.number(), per, note: opt }).optional(),
  links: z.array(z.object({ label: str, url: web })).optional(), image: web.optional(), place: opt,
})
const entry = z.object({
  id, day, ref: opt, time: time.optional(), skipped: z.boolean(), note: str,
  sel: z.record(str, opt), extra: option.array().optional(), actual: z.number().optional(),
  actualPer: per.optional(), stay: z.number().optional(), confirmed: z.boolean().optional(),
  fixed: z.object({ dep: time, arr: time, label: str, fromStop: opt, toStop: opt }).optional(),
  custom: z.object({ title: str, detail: str, kind, cost: z.number(), place: opt,
    lat: z.number().optional(), lon: z.number().optional() }).optional(),
})
const item = z.object({
  id, day, time, timeTransit: time.optional(), kind, title: str, modes: mode.array().optional(),
  place: opt, from: opt, to: opt, options: option.array().min(1),
})
export const metaSchema = z.object({
  name: str, startDate: str, destination: str, origin: str, days: z.int().min(1).max(30),
  slot: str, budget: str, pace: str, lodging: str, interests: str.array(), diet: str, mustGo: str, avoid: str, other: str,
  transport, dayTransport: transport.array().optional(),
})
const schema = z.object({
  id: id.refine(s => /^[a-zA-Z0-9_-]+$/.test(s)), meta: metaSchema, mode, dayModes: mode.array().optional(),
  people: z.int().positive(), createdAt: stamp, updatedAt: stamp, checks: z.record(str, z.boolean()),
  extraChecks: check.array(), hiddenChecks: str.array().optional(), plan: entry.array(),
  dayEdits: z.record(str, z.object({ title: opt, night: opt })),
  content: z.object({
    currency: str.regex(/^[A-Z]{3}$/), cover: web.optional(), items: item.array(), checklist: check.array(),
    days: z.array(z.object({ title: str, night: opt, sunrise: opt, sunset: opt, tips: str.array() })).max(30),
    places: z.record(str, z.object({ lat: z.number(), lon: z.number(), label: str, query: opt })),
  }),
}).refine(t => {
  const refs = new Set(t.content.items.map(i => i.id))
  return refs.size === t.content.items.length && new Set(t.plan.map(e => e.id)).size === t.plan.length
    && t.plan.every(e => e.custom || (e.ref && refs.has(e.ref)))
})
export const validTrip = (x: unknown): x is Trip => schema.safeParse(x).success
export const validDeleted = (x: unknown): x is Record<string, number> => z.record(id, stamp).safeParse(x).success
export const validTrips = (x: unknown): x is Trip[] =>
  Array.isArray(x) && x.every(validTrip) && new Set(x.map(t => t.id)).size === x.length
