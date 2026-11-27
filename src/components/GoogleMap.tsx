/* Google Maps JS API 版地圖：建置時設定 VITE_GOOGLE_MAPS_API_KEY 才會使用，否則改用 SVG 示意地圖。 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { dayRoutes, km } from '@/lib/derive'
import type { MapProps } from './RouteMap'

const KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? ''
export const hasGoogleKey = !!KEY

/* eslint-disable @typescript-eslint/no-explicit-any */
let loader: Promise<any> | null = null
function loadMaps(): Promise<any> {
  if (loader) return loader
  loader = new Promise((res, rej) => {
    const w = window as any
    if (w.google?.maps) return res(w.google.maps)
    const s = document.createElement('script')
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(KEY)}&v=weekly`
    s.async = true
    s.onload = () => (w.google?.maps ? res(w.google.maps) : rej(new Error('maps')))
    s.onerror = () => rej(new Error('maps'))
    document.head.appendChild(s)
  })
  return loader
}

export function GoogleMap({ trip, activeDay, onPick }: MapProps) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<any>(null)
  const layers = useRef<any[]>([])
  const [failed, setFailed] = useState(false)
  const routes = useMemo(() => dayRoutes(trip), [trip])

  useEffect(() => {
    let alive = true
    loadMaps().then(g => {
      if (!alive || !el.current) return
      if (!map.current) map.current = new g.Map(el.current, { disableDefaultUI: true, zoomControl: true, gestureHandling: 'cooperative' })
      layers.current.forEach(l => l.setMap(null)); layers.current = []
      const css = getComputedStyle(document.documentElement)
      const primary = css.getPropertyValue('--primary').trim() || '#3d4b63'
      routes.forEach((r, i) => {
        const path = r.map(p => ({ lat: p.place.lat, lng: p.place.lon }))
        const active = i === activeDay
        layers.current.push(new g.Polyline({ map: map.current, path, strokeColor: active ? primary : '#9aa0a6', strokeOpacity: active ? 1 : 0,
          strokeWeight: active ? 3 : 2, zIndex: active ? 2 : 1,
          icons: active ? [] : [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.8, scale: 2 }, offset: '0', repeat: '10px' }] }))
        if (active) r.forEach(p => {
          if (!p.n) return
          const m = new g.Marker({ map: map.current, position: { lat: p.place.lat, lng: p.place.lon }, label: { text: String(p.n), color: '#fff', fontSize: '11px' }, title: p.place.label })
          m.addListener('click', () => p.rowId && onPick(p.rowId, i))
          layers.current.push(m)
        })
      })
      // fitBounds：排除遠方的出發地
      const all = routes.flat().map(p => p.place)
      if (all.length) {
        const c = { lat: all.reduce((a, p) => a + p.lat, 0) / all.length, lon: all.reduce((a, p) => a + p.lon, 0) / all.length }
        const ds = all.map(p => km(c, p)).sort((a, b) => a - b), md = ds[Math.floor(ds.length / 2)]
        const near = all.filter(p => km(c, p) <= Math.max(md * 4, 60))
        const b = new g.LatLngBounds(); (near.length > 1 ? near : all).forEach(p => b.extend({ lat: p.lat, lng: p.lon }))
        map.current.fitBounds(b, 32)
      }
    }).catch(() => alive && setFailed(true))
    return () => { alive = false }
  }, [routes, activeDay, onPick])

  if (failed) return <p role="alert" className="rounded-lg bg-soft p-4 text-sm text-mute">Google 地圖載入失敗，請檢查 API 金鑰。</p>
  return <div ref={el} className="h-[340px] w-full overflow-hidden rounded-lg bg-soft" role="region" aria-label="Google 地圖" />
}
