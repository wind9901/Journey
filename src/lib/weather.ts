/* 天氣預報：出發前 7 天起到旅程結束，用 Open-Meteo（免金鑰）。每天第一次開啟時更新。 */
import { useEffect, useState } from 'react'
import type { Trip } from './types'
import { dayCount, dayDate, dayLocation } from './derive'

export interface DayWeather { code: number; tmax: number; tmin: number; pop: number | null; sunrise?: string; sunset?: string; fetchedOn: string }
export type WeatherState = { status: 'off' } | { status: 'loading' | 'ready' | 'error'; days: Record<number, DayWeather> }

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const PREFIX = 'trip-notes-wx:'

export function weatherLabel(code: number) {
  if (code === 0) return '晴'
  if (code <= 2) return '晴時多雲'
  if (code === 3) return '陰'
  if (code === 45 || code === 48) return '霧'
  if (code >= 51 && code <= 57) return '毛毛雨'
  if (code >= 61 && code <= 67) return '雨'
  if (code >= 71 && code <= 77) return '雪'
  if (code >= 80 && code <= 82) return '陣雨'
  if (code >= 85 && code <= 86) return '陣雪'
  if (code >= 95) return '雷雨'
  return '—'
}

/** 今天是否在「出發前 7 天到回程日」之間 */
export function forecastWindow(trip: Trip) {
  const start = dayDate(trip.meta.startDate, 0), n = dayCount(trip)
  if (!start) return false
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const end = dayDate(trip.meta.startDate, n - 1)!
  const diff = (start.getTime() - today.getTime()) / 86400000
  return diff <= 7 && today.getTime() <= end.getTime()
}

export function useWeather(trip: Trip): WeatherState {
  const on = forecastWindow(trip)
  const n = dayCount(trip)
  const locKey = Array.from({ length: n }, (_, i) => { const p = dayLocation(trip, i); return p ? `${p.lat.toFixed(2)},${p.lon.toFixed(2)}` : '' }).join('|')
  const [st, setSt] = useState<WeatherState>({ status: 'off' })

  useEffect(() => {
    if (!on) { setSt({ status: 'off' }); return }
    let alive = true
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const todayIso = iso(today)
    const out: Record<number, DayWeather> = {}
    const jobs: Promise<void>[] = []
    locKey.split('|').forEach((loc, i) => {
      const d = dayDate(trip.meta.startDate, i)
      if (!loc || !d) return
      const ahead = (d.getTime() - today.getTime()) / 86400000
      if (ahead < 0 || ahead > 15) return // 預報範圍外
      const date = iso(d), key = `${PREFIX}${loc}:${date}`
      try {
        const c = JSON.parse(localStorage.getItem(key) ?? 'null') as DayWeather | null
        if (c && c.fetchedOn === todayIso) { out[i] = c; return }
      } catch { /* ignore */ }
      const [lat, lon] = loc.split(',')
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=auto&start_date=${date}&end_date=${date}`
      jobs.push(fetch(url).then(r => { if (!r.ok) throw new Error(); return r.json() }).then(j => {
        const dd = j.daily
        const w: DayWeather = {
          code: dd.weather_code?.[0] ?? -1, tmax: Math.round(dd.temperature_2m_max?.[0]), tmin: Math.round(dd.temperature_2m_min?.[0]),
          pop: dd.precipitation_probability_max?.[0] ?? null, sunrise: dd.sunrise?.[0]?.slice(11, 16), sunset: dd.sunset?.[0]?.slice(11, 16), fetchedOn: todayIso,
        }
        out[i] = w
        try { localStorage.setItem(key, JSON.stringify(w)) } catch { /* ignore */ }
      }))
    })
    if (!jobs.length) { setSt({ status: 'ready', days: out }); return }
    setSt({ status: 'loading', days: { ...out } })
    Promise.allSettled(jobs).then(rs => {
      if (!alive) return
      const failed = rs.some(r => r.status === 'rejected')
      setSt({ status: failed && !Object.keys(out).length ? 'error' : 'ready', days: out })
    })
    return () => { alive = false }
  }, [on, locKey, trip.meta.startDate])

  return st
}
