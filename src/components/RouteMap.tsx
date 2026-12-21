import { useOnline } from '@/lib/network'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Place, Trip } from '@/lib/types'
import { dayFocus, dayRoutes, km, rows, type RoutePoint } from '@/lib/derive'
import { GoogleMap } from './GoogleMap'
import { hasGoogleKey } from '@/lib/gmaps'

export interface MapProps { trip: Trip; activeDay: number; onPick: (rowId: string, day: number) => void; compact?: boolean }

export function RouteMap(props: MapProps) {
  if (useOnline() && hasGoogleKey && !props.compact) return <GoogleMap {...props} />
  return <SvgMap {...props} />
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current; if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

const NICE = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]

export function project(points: Place[], W: number, H: number, pad: number) {
  const lat = [...points.map(p => p.lat)].sort((a, b) => a - b), lon = [...points.map(p => p.lon)].sort((a, b) => a - b)
  const center = { lat: lat[Math.floor(lat.length / 2)] ?? 0, lon: lon[Math.floor(lon.length / 2)] ?? 0 }
  const ds = points.map(p => km(center, p)).sort((a, b) => a - b)
  const md = ds[Math.floor(ds.length / 2)] ?? 0
  const thr = Math.max(md * 4, 25)
  let near = points.filter(p => km(center, p) <= thr)
  if (near.length < 2) near = points
  const lat0 = near.reduce((a, p) => a + p.lat, 0) / Math.max(1, near.length)
  const kx = Math.cos((lat0 * Math.PI) / 180) * 111.32, ky = 110.57
  const xs = near.map(p => p.lon * kx), ys = near.map(p => -p.lat * ky)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const s = Math.min((W - pad * 2) / Math.max(x1 - x0, 0.5), (H - pad * 2) / Math.max(y1 - y0, 0.5))
  const ox = (W - (x1 - x0) * s) / 2, oy = (H - (y1 - y0) * s) / 2
  const raw = (p: Place) => [ox + (p.lon * kx - x0) * s, oy + (-p.lat * ky - y0) * s] as [number, number]
  const cx = W / 2, cy = H / 2, m = 22
  const isFar = (p: Place) => !near.includes(p) && near !== points
  const pos = (p: Place): [number, number] => {
    const [x, y] = raw(p)
    if (x >= m && x <= W - m && y >= m && y <= H - m) return [x, y]
    const dx = x - cx, dy = y - cy
    const t = Math.min(dx ? ((dx > 0 ? W - m : m) - cx) / dx : Infinity, dy ? ((dy > 0 ? H - m : m) - cy) / dy : Infinity)
    return [cx + dx * t, cy + dy * t]
  }
  return { pos, raw, isFar, s, center }
}

function SvgMap({ trip, activeDay, onPick, compact }: MapProps) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const H = compact ? Math.round(W * (2 / 3)) : W < 600 ? Math.max(220, Math.round(W * 0.62)) : Math.max(260, Math.min(420, Math.round(W * 0.78)))
  const routes = useMemo(() => dayRoutes(trip), [trip])
  const allRows = useMemo(() => rows(trip), [trip])
  const pts = useMemo(() => {
    const seen = new Map<string, Place>()
    routes.flat().forEach(p => seen.set(p.key, p.place))
    return [...seen.values()]
  }, [routes])

  if (!W) return <div ref={ref} className="w-full" style={{ height: compact ? 120 : 300 }} />
  if (!pts.length) return (
    <div ref={ref} className="grid w-full place-items-center rounded-lg bg-soft text-sm text-mute" style={{ height: H }}>
      {compact ? '' : '還沒有地點，交給 AI 規劃後會出現在這裡'}
    </div>
  )

  const pad = compact ? 34 : 40
  const focus = compact ? pts : dayFocus(routes, activeDay)
  const { pos, raw, isFar, s, center } = project(focus.length ? focus : pts, W, H, pad)
  const act = routes[activeDay] ?? []
  const actKeys = new Set(act.map(p => p.key))
  const at = (pl: Place, key?: string) => (compact || (key && actKeys.has(key)) ? pos(pl) : raw(pl))
  const line = (r: RoutePoint[]) => r.map(p => at(p.place, p.key).map(v => v.toFixed(1)).join(',')).join(' ')

  if (compact) {
    // 首頁卡片：每天的終點（過夜地）＋出發地，標上地名
    const marks: { place: Place; label: string; n: string }[] = []
    const first = routes.find(r => r.length)?.[0]
    if (first) marks.push({ place: first.place, label: first.place.label, n: '出發' })
    routes.forEach((r, i) => { const last = r[r.length - 1]; if (last && !marks.some(m => m.place === last.place)) marks.push({ place: last.place, label: last.place.label, n: String(i + 1) }) })
    const boxes: number[][] = [[W - 58, 0, W, 58], ...pts.map(p => { const [x, y] = pos(p); return [x - 4, y - 4, x + 4, y + 4] })]
    const hitC = (r: number[]) => boxes.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])
    const labs: JSX.Element[] = []
    marks.forEach((m, i) => {
      const [x, y] = pos(m.place)
      const far = isFar(m.place)
      let t = m.label
      if (t.length > 7) t = t.slice(0, 6) + '…'
      if (far) t += ` ${Math.round(km(center, m.place))}km`
      const w = t.length * 10.5 + 26
      for (const [dx, dy] of [[1, 0], [-1, 0], [1, -1], [-1, 1]]) {
        const lx = dx > 0 ? x + 7 : x - 7 - w, ly = y + dy * 14
        const r = [lx, ly - 9, lx + w, ly + 9]
        if (r[0] < 2 || r[2] > W - 2 || r[1] < 2 || r[3] > H - 2 || hitC(r)) continue
        boxes.push(r)
        labs.push(
          <g key={i} transform={`translate(${lx},${ly})`}>
            <rect x={0} y={-9} width={w} height={18} rx={9} fill="var(--bg)" opacity={0.85} />
            <text x={9} y={4} fontSize={10} fontWeight={700} fill="var(--primary)" className="num">{m.n === '出發' ? '◎' : m.n}</text>
            <text x={22} y={4} fontSize={11} fill="var(--ink)">{t}</text>
          </g>,
        )
        break
      }
    })
    return (
      <div ref={ref} className="w-full">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden className="block">
          {routes.map((r, i) => <polyline key={i} points={line(r)} fill="none" stroke="var(--primary)" strokeWidth={1.6} opacity={0.7} strokeLinejoin="round" />)}
          {pts.map((p, i) => { const [x, y] = pos(p); return <circle key={i} cx={x} cy={y} r={2.5} fill="var(--bg)" stroke="var(--primary)" strokeWidth={1.4} /> })}
          {marks.map((m, i) => { const [x, y] = pos(m.place); return <circle key={'m' + i} cx={x} cy={y} r={4.5} fill="var(--primary)" /> })}
          {labs}
        </svg>
      </div>
    )
  }

  // 比例尺
  const target = W / 4 / s
  const sb = NICE.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a))
  const sbw = sb * s

  // 標籤避讓
  const boxes: number[][] = act.map(p => { const [x, y] = pos(p.place); return [x - 12, y - 12, x + 12, y + 12] })
  const hit = (r: number[]) => boxes.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])
  const labels: JSX.Element[] = []
  act.forEach((p, i) => {
    const row = allRows.find(r => r.entry.id === p.rowId)
    let name = row?.name ?? p.place.label
    const far = isFar(p.place)
    if (far) name += ` ${Math.round(km(center, p.place))}km`
    const lab = name.length > 12 ? name.slice(0, 11) + '…' : name
    const w = lab.length * 11.5 + 4
    const [x, y] = pos(p.place)
    for (const side of [1, -1]) {
      const lx = x + side * 15, r = side > 0 ? [lx, y - 9, lx + w, y + 9] : [lx - w, y - 9, lx, y + 9]
      if (r[0] < 2 || r[2] > W - 2 || hit(r)) continue
      boxes.push(r)
      labels.push(<text key={i} x={lx} y={y + 4} textAnchor={side > 0 ? 'start' : 'end'} fontSize={12} fill="var(--ink)" paintOrder="stroke" stroke="var(--bg)" strokeWidth={4} strokeLinejoin="round">{lab}</text>)
      break
    }
  })

  return (
    <div ref={ref} className="w-full">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`第 ${activeDay + 1} 天路線圖，${act.filter(p => p.n).length} 個地點`} className="block select-none">
        <rect width={W} height={H} rx={10} fill="var(--soft)" />
        {/* 其他天：灰色虛線 */}
        {routes.map((r, i) => i === activeDay ? null : (
          <g key={i}>
            <polyline points={line(r)} fill="none" stroke="var(--off)" strokeWidth={1.2} strokeDasharray="4 4" />
            {r.map((p, k) => { const [x, y] = at(p.place, p.key); return <circle key={k} cx={x} cy={y} r={2.5} fill="var(--off)" /> })}
          </g>
        ))}
        {/* 當天：主色實線＋編號 */}
        <polyline points={line(act)} fill="none" stroke="var(--primary)" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
        {act.map((p, i) => {
          const [x, y] = pos(p.place)
          if (!p.n) return <circle key={i} cx={x} cy={y} r={4} fill="var(--bg)" stroke="var(--primary)" strokeWidth={1.5} />
          const go = () => p.rowId && onPick(p.rowId, activeDay)
          return (
            <g key={i} role="button" tabIndex={0} aria-label={`${p.n}. ${allRows.find(r => r.entry.id === p.rowId)?.name ?? p.place.label}`}
              onClick={go} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } }} className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-[3]">
              <circle cx={x} cy={y} r={11} fill="var(--accent)" stroke="var(--bg)" strokeWidth={2.5} />
              <text x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff" className="num">{p.n}</text>
            </g>
          )
        })}
        {labels}
        {/* 北方箭頭 */}
        <g transform={`translate(${W - 24},26)`} aria-hidden>
          <path d="M0,-12 L6,6 L0,2 L-6,6 Z" fill="var(--ink)" opacity={0.75} />
          <text y={18} textAnchor="middle" fontSize={10} fill="var(--mute)">N</text>
        </g>
        {/* 比例尺 */}
        <g transform={`translate(14,${H - 16})`} aria-hidden>
          <path d={`M0,-5 V0 H${sbw} V-5`} fill="none" stroke="var(--ink)" strokeWidth={1.2} opacity={0.7} />
          <text x={sbw + 6} y={1} fontSize={10} fill="var(--mute)" className="num">{sb} km</text>
        </g>
      </svg>
    </div>
  )
}
