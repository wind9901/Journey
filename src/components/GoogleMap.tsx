/* Google Maps JS API 版地圖：建置時設定 VITE_GOOGLE_MAPS_API_KEY 才會使用，否則改用 SVG 示意地圖。 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { dayFocus, dayRoutes, km } from '@/lib/derive'
import type { MapProps } from './RouteMap'
import { loadMaps } from '@/lib/gmaps'

export { hasGoogleKey } from '@/lib/gmaps'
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
