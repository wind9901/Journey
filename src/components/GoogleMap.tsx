/* Google Maps JS API 版地圖：建置時設定 VITE_GOOGLE_MAPS_API_KEY 才會使用，否則改用 SVG 示意地圖。 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { dayFocus, dayRoutes, km } from '@/lib/derive'
import type { MapProps } from './RouteMap'
import { loadMaps } from '@/lib/gmaps'

export { hasGoogleKey } from '@/lib/gmaps'

/* 低彩度地圖，配合網站的米灰色調 */
export const MAP_LIGHT = [
  { elementType: 'geometry', stylers: [{ color: '#ecebe7' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#6f6e6b' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#f4f3f1' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', elementType: 'labels.icon', stylers: [{ saturation: -100 }, { lightness: 20 }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#dcd8cf' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#c9d6df' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#e4e3dc' }] },
  { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: '#c9c6bf' }] },
]
export const MAP_DARK = [
  { elementType: 'geometry', stylers: [{ color: '#23221f' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#c2bdb3' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1c1b19' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', elementType: 'labels.icon', stylers: [{ saturation: -100 }, { lightness: -20 }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#33312d' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#403d38' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#1a2630' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#272622' }] },
]
/* eslint-disable @typescript-eslint/no-explicit-any */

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
      const dark = document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)
      if (!map.current) map.current = new g.Map(el.current, { disableDefaultUI: true, zoomControl: true, gestureHandling: 'cooperative', styles: dark ? MAP_DARK : MAP_LIGHT, backgroundColor: dark ? '#22211f' : '#ebe9e4' })
      else map.current.setOptions({ styles: dark ? MAP_DARK : MAP_LIGHT })
      layers.current.forEach(l => l.setMap(null)); layers.current = []
      const css = getComputedStyle(document.documentElement)
      const primary = dark ? '#a9bcd8' : '#3d4b63'
      const accent = css.getPropertyValue('--accent').trim() || '#c8432f'
      routes.forEach((r, i) => {
        const path = r.map(p => ({ lat: p.place.lat, lng: p.place.lon }))
        const active = i === activeDay
        layers.current.push(new g.Polyline({ map: map.current, path, strokeColor: active ? primary : '#9aa0a6', strokeOpacity: active ? 1 : 0,
          strokeWeight: active ? 3 : 2, zIndex: active ? 2 : 1,
          icons: active ? [] : [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.8, scale: 2 }, offset: '0', repeat: '10px' }] }))
        if (active) r.forEach(p => {
          if (!p.n) return
          const m = new g.Marker({ map: map.current, position: { lat: p.place.lat, lng: p.place.lon }, title: p.place.label,
            label: { text: String(p.n), color: '#fff', fontSize: '11px', fontWeight: '700' },
            icon: { path: g.SymbolPath.CIRCLE, scale: 11, fillColor: accent, fillOpacity: 1, strokeColor: dark ? '#22211f' : '#ffffff', strokeWeight: 2.5 } })
          m.addListener('click', () => p.rowId && onPick(p.rowId, i))
          layers.current.push(m)
        })
      })
      // fitBounds：縮放到當天的行程區域（排除遠方的點）
      const focus = dayFocus(routes, activeDay)
      if (focus.length) {
        const c = { lat: focus.reduce((a, p) => a + p.lat, 0) / focus.length, lon: focus.reduce((a, p) => a + p.lon, 0) / focus.length }
        const ds = focus.map(p => km(c, p)).sort((a, b) => a - b), md = ds[Math.floor(ds.length / 2)]
        const near = focus.filter(p => km(c, p) <= Math.max(md * 4, 25))
        const pts = near.length ? near : focus
        if (pts.length === 1) { map.current.setCenter({ lat: pts[0].lat, lng: pts[0].lon }); map.current.setZoom(13) }
        else { const b = new g.LatLngBounds(); pts.forEach(p => b.extend({ lat: p.lat, lng: p.lon })); map.current.fitBounds(b, 36) }
      }
    }).catch(() => alive && setFailed(true))
    return () => { alive = false }
  }, [routes, activeDay, onPick])

  if (failed) return <p role="alert" className="rounded-lg bg-soft p-4 text-sm text-mute">Google 地圖載入失敗，請檢查 API 金鑰。</p>
  return <div ref={el} className="h-[340px] w-full overflow-hidden rounded-lg bg-soft" role="region" aria-label="Google 地圖" />
}
