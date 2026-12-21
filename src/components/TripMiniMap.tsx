import { useOnline } from '@/lib/network'
/* 首頁卡片的路線總覽：Google 地圖底圖（與每日行程地圖同一套淡雅樣式），畫出整趟路線與每晚住宿地。
   沒有金鑰或載入失敗時改用手繪示意圖。捲到畫面內才載入。 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Trip } from '@/lib/types'
import { dayRoutes } from '@/lib/derive'
import { hasGoogleKey, loadMaps } from '@/lib/gmaps'
import { MAP_DARK, MAP_LIGHT } from './GoogleMap'
import { HandMap } from './HandMap'
/* eslint-disable @typescript-eslint/no-explicit-any */

const isDark = () => document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)

export function TripMiniMap({ trip }: { trip: Trip }) {
  const online = useOnline()
  const el = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const [failed, setFailed] = useState(false)
  const routes = useMemo(() => dayRoutes(trip), [trip])
  const pts = routes.flat()

  useEffect(() => {
    const n = el.current; if (!n) return
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { setVisible(true); io.disconnect() } }, { rootMargin: '200px' })
    io.observe(n); return () => io.disconnect()
  }, [online, routes])

  useEffect(() => {
    if (!online || !visible || !hasGoogleKey || pts.length < 1) return
    let alive = true
    loadMaps().then(g => {
      if (!alive || !el.current) return
      const dark = isDark()
      const map = new g.Map(el.current, { disableDefaultUI: true, gestureHandling: 'none', keyboardShortcuts: false, clickableIcons: false,
        styles: dark ? MAP_DARK : MAP_LIGHT, backgroundColor: dark ? '#22211f' : '#ebe9e4' })
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#c8432f'
      const line = dark ? '#a9bcd8' : '#3d4b63'
      const path = pts.map(p => ({ lat: p.place.lat, lng: p.place.lon }))
      new g.Polyline({ map, path, strokeColor: line, strokeOpacity: 0.9, strokeWeight: 2.5 })
      // 小點：所有停留點；大圓：每天的終點（住宿地），標上第幾天
      pts.forEach(p => new g.Marker({ map, position: { lat: p.place.lat, lng: p.place.lon }, clickable: false,
        icon: { path: g.SymbolPath.CIRCLE, scale: 3, fillColor: line, fillOpacity: 1, strokeColor: dark ? '#22211f' : '#fff', strokeWeight: 1.5 } }))
      routes.forEach((r, i) => {
        const end = r[r.length - 1]; if (!end) return
        new g.Marker({ map, position: { lat: end.place.lat, lng: end.place.lon }, clickable: false, zIndex: 10 + i,
          label: { text: String(i + 1), color: '#fff', fontSize: '10px', fontWeight: '700' },
          icon: { path: g.SymbolPath.CIRCLE, scale: 9, fillColor: accent, fillOpacity: 1, strokeColor: dark ? '#22211f' : '#fff', strokeWeight: 2 } })
      })
      if (pts.length === 1) { map.setCenter(path[0]); map.setZoom(11) }
      else { const b = new g.LatLngBounds(); path.forEach(p => b.extend(p)); map.fitBounds(b, { top: 28, bottom: 40, left: 24, right: 24 }) }
    }).catch(() => alive && setFailed(true))
    return () => { alive = false }
  }, [online, visible, routes]) // eslint-disable-line

  if (!online || !hasGoogleKey || failed || pts.length < 1) return <HandMap trip={trip} />
  return <div ref={el} className="mini-map h-full w-full" role="img" aria-label={`${trip.meta.name} 路線地圖`} />
}
