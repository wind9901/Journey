/* Google Maps JS API 載入（含 places，用來抓地點照片）。需建置時設定 VITE_GOOGLE_MAPS_API_KEY。 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from 'react'

export const MAPS_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? ''
export const hasGoogleKey = !!MAPS_KEY

let loader: Promise<any> | null = null
export function loadMaps(): Promise<any> {
  if (loader) return loader
  loader = new Promise((res, rej) => {
    const w = window as any
    if (w.google?.maps?.Map) return res(w.google.maps)
    const s = document.createElement('script')
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(MAPS_KEY)}&v=weekly&libraries=places&language=zh-TW`
    s.async = true
    s.onload = () => (w.google?.maps ? res(w.google.maps) : rej(new Error('maps')))
    s.onerror = () => { loader = null; rej(new Error('maps')) }
    document.head.appendChild(s)
  })
  return loader
}

/* ---------- 地點照片（Places API New） ---------- */
export interface PlacePhotos { photos: { url: string; by: string; byUrl?: string }[]; mapsUrl?: string; rating?: number; ratingCount?: number; at: number }
const PREFIX = 'trip-notes-place2:'
const TTL = 7 * 86400_000
const mem = new Map<string, Promise<PlacePhotos | null>>()

function cached(q: string): PlacePhotos | null {
  try { const c = JSON.parse(localStorage.getItem(PREFIX + q) ?? 'null') as PlacePhotos | null; return c && Date.now() - c.at < TTL ? c : null } catch { return null }
}

export function fetchPhotos(query: string, near?: { lat: number; lon: number }): Promise<PlacePhotos | null> {
  if (!hasGoogleKey || !query) return Promise.resolve(null)
  const c = cached(query); if (c) return Promise.resolve(c)
  if (navigator.onLine === false) return Promise.resolve(null)
  if (mem.has(query)) return mem.get(query)!
  lastError = ''
  const p = (async () => {
    const maps = await loadMaps()
    const { Place } = await maps.importLibrary('places')
    const req: any = { textQuery: query, fields: ['displayName', 'photos', 'googleMapsURI', 'rating', 'userRatingCount'], maxResultCount: 1, language: 'zh-TW' }
    if (near) req.locationBias = { center: { lat: near.lat, lng: near.lon }, radius: 5000 }
    const { places } = await Place.searchByText(req)
    const pl = places?.[0]
    if (!pl) return null
    const out: PlacePhotos = {
      photos: (pl.photos ?? []).slice(0, 4).map((ph: any) => ({
        url: ph.getURI({ maxWidth: 800, maxHeight: 600 }),
        by: ph.authorAttributions?.[0]?.displayName ?? '',
        byUrl: ph.authorAttributions?.[0]?.uri,
      })),
      mapsUrl: pl.googleMapsURI ?? undefined, rating: typeof pl.rating === 'number' ? pl.rating : undefined,
      ratingCount: typeof pl.userRatingCount === 'number' ? pl.userRatingCount : undefined, at: Date.now(),
    }
    try { localStorage.setItem(PREFIX + query, JSON.stringify(out)) } catch { /* ignore */ }
    return out
  })().catch((e: unknown) => {
    mem.delete(query)
    const msg = String((e as { message?: string })?.message ?? e)
    console.warn('[たびログ] 地點照片載入失敗：', msg)
    lastError = /PERMISSION_DENIED|not been used|disabled|not authorized|ApiTargetBlocked|API_KEY/i.test(msg)
      ? '金鑰沒有 Places API (New) 的權限：請在 Google Cloud 啟用 Places API (New)，並在金鑰的 API 限制加勾它'
      : /RefererNotAllowed|referer/i.test(msg) ? '金鑰的網站限制不包含這個網址'
      : /billing/i.test(msg) ? '這個 Google Cloud 專案還沒綁定付款方式'
      : '照片載入失敗（' + msg.slice(0, 120) + '）'
    throw e
  }).catch(() => null)
  mem.set(query, p)
  return p
}
export let lastError = ''

export function usePhotos(query: string, near?: { lat: number; lon: number }, enabled = true) {
  const [data, setData] = useState<PlacePhotos | null>(() => (enabled ? cached(query) : null))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!enabled || !hasGoogleKey || !query) return
    let alive = true
    const c = cached(query); if (c) { setData(c); return }
    setLoading(true)
    fetchPhotos(query, near).then(r => { if (alive) { setData(r); setLoading(false); setError(r ? '' : lastError) } })
    return () => { alive = false }
  }, [query, enabled]) // eslint-disable-line
  return { data, loading, error }
}
