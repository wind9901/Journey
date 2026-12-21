/* 首頁卡片用的手繪風行程總覽：把地點分成幾個區域（約 25 km 內算同一區），畫成手繪圈圈，依行程順序用手繪箭頭連起來。 */
import { Flag, MountainSnow, Waves, Trees, MapPin } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Place, Trip } from '@/lib/types'
import { dayRoutes, km } from '@/lib/derive'

interface Region { id: number; pts: Place[]; c: Place; label: string }

function rng(seed: string) {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000 }
}

function blobPath(cx: number, cy: number, r: number, rand: () => number) {
  const n = 9, pts: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, rr = r * (0.82 + rand() * 0.36)
    pts.push([cx + Math.cos(a) * rr * 1.15, cy + Math.sin(a) * rr * 0.9])
  }
  // Catmull-Rom → 三次貝茲，閉合
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n]
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`
  }
  return d + 'Z'
}

export function HandMap({ trip }: { trip: Trip }) {
  const ref = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(0)
  useEffect(() => {
    const el = ref.current; if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  const H = Math.round(W * (2 / 3))

  const { regions, seq } = useMemo(() => {
    const routes = dayRoutes(trip)
    const regions: Region[] = []
    const find = (p: Place) => regions.find(r => km(r.c, p) <= 25)
    const order: number[] = []
    routes.flat().forEach(rp => {
      let r = find(rp.place)
      if (!r) { r = { id: regions.length, pts: [], c: rp.place, label: '' }; regions.push(r) }
      if (!r.pts.includes(rp.place)) {
        r.pts.push(rp.place)
        r.c = { lat: r.pts.reduce((a, p) => a + p.lat, 0) / r.pts.length, lon: r.pts.reduce((a, p) => a + p.lon, 0) / r.pts.length, label: '' }
      }
      if (order[order.length - 1] !== r.id) order.push(r.id)
    })
    // 區域名稱：當晚住宿地 → 出發地 → 第一個地點
    routes.forEach((r, i) => {
      const last = r[r.length - 1]; if (!last) return
      const reg = regions.find(g => g.pts.includes(last.place))
      const night = trip.dayEdits[i]?.night ?? trip.content.days[i]?.night
      if (reg && !reg.label && night) reg.label = night
    })
    const first = routes.find(r => r.length)?.[0]
    if (first) { const reg = regions.find(g => g.pts.includes(first.place)); if (reg && !reg.label) reg.label = trip.meta.origin || first.place.label }
    // 只保留主要區域（住宿地、出發地或有多個地點的地方），路過的小點不另外畫
    const keep = regions.filter(g => g.label || g.pts.length >= 2)
    keep.forEach(g => { if (!g.label) g.label = g.pts[0].label })
    keep.forEach(g => { if (g.label.length > 6) g.label = g.label.slice(0, 6) })
    const ids = new Map(keep.map((g, i) => [g.id, i]))
    const seq: number[] = []
    order.forEach(id => { const k = ids.get(id); if (k != null && seq[seq.length - 1] !== k) seq.push(k) })
    return { regions: keep, seq }
  }, [trip])

  if (!W) return <div ref={ref} className="aspect-[3/2] w-full" />
  if (!regions.length) return <div ref={ref} className="grid aspect-[3/2] w-full place-items-center text-sm text-mute">還沒有地點</div>

  const rand = rng(trip.id)
  const R = regions.map(r => {
    const spread = Math.max(0, ...r.pts.map(p => km(r.c, p)))
    return Math.min(30, Math.max(16, 14 + spread * 0.9))
  })
  // 概略位置：以中心為準把距離壓縮（遠的拉近、近的拉開），再分開互相重疊的圈
  const c0 = { lat: regions.reduce((a, r) => a + r.c.lat, 0) / regions.length, lon: regions.reduce((a, r) => a + r.c.lon, 0) / regions.length }
  const kx = Math.cos((c0.lat * Math.PI) / 180) * 111.32
  const raw = regions.map(r => {
    const x = (r.c.lon - c0.lon) * kx, y = -(r.c.lat - c0.lat) * 110.57, d = Math.hypot(x, y)
    const f = d > 0.5 ? Math.pow(d, -0.45) : 1
    return [x * f, y * f]
  })
  const pad = Math.min(60, W * .16)
  const xs = raw.map(p => p[0]), ys = raw.map(p => p[1])
  const spanX = Math.max(1e-3, Math.max(...xs) - Math.min(...xs)), spanY = Math.max(1e-3, Math.max(...ys) - Math.min(...ys))
  let sx = (W - pad * 2) / spanX, sy = (H - pad * 2) / spanY
  const sMin = Math.min(sx, sy); sx = Math.min(sx, sMin * 2); sy = Math.min(sy, sMin * 2)
  const ox = (W - spanX * sx) / 2 - Math.min(...xs) * sx, oy = (H - spanY * sy) / 2 - Math.min(...ys) * sy
  const P: [number, number][] = regions.length === 1 ? [[W / 2, H / 2]] : raw.map(([x, y]) => [ox + x * sx, oy + y * sy])
  for (let it = 0; it < 80; it++) {
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const dx = P[j][0] - P[i][0], dy = P[j][1] - P[i][1], d = Math.hypot(dx, dy) || 0.01, need = R[i] + R[j] + 56
      if (d < need) { const m = (need - d) / 2, ux = dx / d, uy = dy / d; P[i][0] -= ux * m; P[i][1] -= uy * m; P[j][0] += ux * m; P[j][1] += uy * m }
    }
    P.forEach((p, i) => {
      p[0] = Math.min(W - R[i] - 16, Math.max(R[i] + 16, p[0])); p[1] = Math.min(H - R[i] - 8, Math.max(R[i] + 26, p[1]))
      // 避開右上角的選單按鈕
      if (p[0] > W - 64 - R[i] && p[1] < 78 + R[i]) p[1] = 78 + R[i]
    })
  }
  const fid = 'sk-' + trip.id.replace(/[^a-z0-9]/gi, '')

  // 箭頭：相鄰區域之間的弧線，起訖點縮到圈外
  const arrows: string[] = []
  for (let i = 1; i < seq.length; i++) {
    const a = seq[i - 1], b = seq[i]
    const [x1, y1] = P[a], [x2, y2] = P[b]
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1
    const ux = dx / L, uy = dy / L
    const sx = x1 + ux * (R[a] + 4), sy = y1 + uy * (R[a] + 4), ex = x2 - ux * (R[b] + 6), ey = y2 - uy * (R[b] + 6)
    if (Math.hypot(ex - sx, ey - sy) < 8) continue
    const bend = (i % 2 ? 1 : -1) * Math.min(28, L * 0.18)
    const mx = (sx + ex) / 2 - uy * bend, my = (sy + ey) / 2 + ux * bend
    arrows.push(`M${sx.toFixed(1)},${sy.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`)
  }

  // 標籤避讓
  const boxes: number[][] = [[W - 58, 0, W, 58], ...P.map(([x, y], i) => [x - R[i] * 1.1, y - R[i] * 0.9, x + R[i] * 1.1, y + R[i] * 0.9])]
  const labels = regions.map((g, i) => {
    const [x, y] = P[i]
    const t = g.label
    const w = t.length * 15 + 10
    const cands = [[x, y - R[i] - 6, 'middle'], [x, y + R[i] + 16, 'middle'], [x + R[i] + 6, y + 5, 'start'], [x - R[i] - 6, y + 5, 'end'],
      [x + R[i] * 0.7, y - R[i] - 4, 'start'], [x - R[i] * 0.7, y - R[i] - 4, 'end'], [x + R[i] * 0.7, y + R[i] + 16, 'start'], [x - R[i] * 0.7, y + R[i] + 16, 'end']] as [number, number, string][]
    for (const [lx, ly, anchor] of cands) {
      const x0 = anchor === 'middle' ? lx - w / 2 : anchor === 'start' ? lx : lx - w
      const box = [x0, ly - 17, x0 + w, ly + 6]
      if (box[0] < 2 || box[2] > W - 2 || box[1] < 2 || box[3] > H - 2) continue
      if (boxes.some(q => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) continue
      boxes.push(box)
      return <text key={i} x={lx} y={ly} textAnchor={anchor as 'middle'} className="hand-font" fontSize={14} fill="var(--ink)">{t}</text>
    }
    // 都放不下時，放在圈的上方（寧可貼近也不要不見）
    const fy = Math.max(16, y - R[i] - 6)
    return <text key={i} x={Math.min(W - 4, Math.max(4, x))} y={fy} textAnchor="middle" className="hand-font" fontSize={13} fill="var(--ink)" paintOrder="stroke" stroke="var(--soft)" strokeWidth={4}>{t}</text>
  })

  return (
    <div ref={ref} className="w-full">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden className="block">
        <defs>
          <filter id={fid} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" />
            <feDisplacementMap in="SourceGraphic" scale="3.2" />
          </filter>
          <marker id={fid + 'a'} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M1,1 L8,5 L1,9" fill="none" stroke="var(--primary)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </marker>
        </defs>
        <g filter={`url(#${fid})`}>
          {regions.map((g, i) => {
            const d = blobPath(P[i][0], P[i][1], R[i], rand)
            return (
              <g key={i}>
                <path d={d} fill="var(--primary)" opacity={0.13} />
                <path d={d} fill="none" stroke="var(--primary)" strokeWidth={1.5} opacity={0.8} />
                <path d={blobPath(P[i][0] + 1.5, P[i][1] - 1, R[i] * 0.97, rand)} fill="none" stroke="var(--primary)" strokeWidth={0.8} opacity={0.45} />
              </g>
            )
          })}
          {arrows.map((d, i) => <path key={i} d={d} fill="none" stroke="var(--primary)" strokeWidth={1.6} strokeLinecap="round" strokeDasharray="5 4" markerEnd={`url(#${fid}a)`} />)}
        </g>
        {regions.map((region, i) => {
          const Icon = i === seq[0] ? Flag : /湖|海|川|溫泉/.test(region.label) ? Waves
            : /山|岳/.test(region.label) ? MountainSnow : /森|公園/.test(region.label) ? Trees : MapPin
          const size = R[i] * 1.02
          return <Icon key={i} size={size} x={P[i][0] - size/2} y={P[i][1] - size/2}
            color={i === seq[0] ? 'var(--accent)' : 'var(--primary)'} strokeWidth={1.8} />
        })}
        {labels}
      </svg>
    </div>
  )
}
