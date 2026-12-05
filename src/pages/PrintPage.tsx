import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Download, Loader2, Printer } from 'lucide-react'
import type { Trip } from '@/lib/types'
import { KIND_LABEL, KIND_ORDER, KIND_SHORT, MODE_LABEL } from '@/lib/types'
import { useStore } from '@/lib/store'
import { costs, dateRange, dayCount, dayDate, fmtShort, fmtWeek, modeOf, money, rows } from '@/lib/derive'
import { fileBase } from '@/lib/exporter'
import { saveFile } from '@/lib/platform'
import { toast } from '@/lib/toast'
import { AppHeader } from '@/components/AppHeader'
import { fetchPhotos, hasGoogleKey, MAPS_KEY } from '@/lib/gmaps'
import type { Place } from '@/lib/types'
import { HandMap } from '@/components/HandMap'
import { Button } from '@/components/ui/button'

/* 固定淺色、A4 寬度（794px），讓 PDF 不受深色主題影響 */
const SHEET_VARS = {
  '--bg': '#ffffff', '--ink': '#1d1d1b', '--mute': '#6b6a66', '--line': '#dddcd8', '--soft': '#f3f2ef', '--card': '#f7f6f3', '--solid': '#ffffff',
  '--primary': '#3d4b62', '--primary-fg': '#fff', '--off': '#a3a19c',
  '--ok': '#3f8a55', '--warn': '#b07a1e', '--bad': '#bf3d2e', '--info': '#3a72b0',
  '--c-transport': '#3d4b62', '--c-hotel': '#5f90a8', '--c-meal': '#c9963f', '--c-sight': '#4d9a7c',
} as React.CSSProperties
const COL = { transport: 'var(--c-transport)', hotel: 'var(--c-hotel)', meal: 'var(--c-meal)', sight: 'var(--c-sight)' }

export function PrintPage() {
  const { id } = useParams()
  const trip = useStore(s => s.trips.find(t => t.id === id))
  const [withAlt, setWithAlt] = useState(true)
  const [withNote, setWithNote] = useState(true)
  const [busy, setBusy] = useState(false)
  const [withPhoto, setWithPhoto] = useState(hasGoogleKey)
  const [photos, setPhotos] = useState<Record<string, string>>({})
  const [photoProg, setPhotoProg] = useState<[number, number] | null>(null)
  useEffect(() => {
    if (!trip || !withPhoto || !hasGoogleKey) return
    let alive = true
    const targets = rows(trip).filter(r => !r.skipped && (r.kind === 'sight' || r.kind === 'meal'))
    ;(async () => {
      let done = 0
      setPhotoProg([0, targets.length])
      const queue = [...targets]
      const worker = async () => {
        for (let r = queue.shift(); r; r = queue.shift()) {
          const o = r.opt
          const q = r.place?.query || o?.sub || o?.name || r.name
          const url = await photoDataUrl(q, r.place)
          if (!alive) return
          if (url) setPhotos(p => ({ ...p, [r!.entry.id]: url }))
          setPhotoProg([++done, targets.length])
        }
      }
      await Promise.all([worker(), worker(), worker()])
      if (alive) setPhotoProg(null)
    })()
    return () => { alive = false }
  }, [trip?.id, withPhoto]) // eslint-disable-line
  const sheet = useRef<HTMLDivElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  useEffect(() => {
    const f = () => setZoom(Math.min(1, (window.innerWidth - 16) / 794))
    f(); addEventListener('resize', f); return () => removeEventListener('resize', f)
  }, [])
  if (!trip) return <><AppHeader title="找不到旅程" /><p className="p-8 text-center"><Link to="/" className="text-primary underline">回到首頁</Link></p></>

  const download = async () => {
    if (!sheet.current) return
    setBusy(true)
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')])
      await document.fonts?.ready
      if (wrap.current) wrap.current.style.zoom = '1'
      const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
      const PW = pdf.internal.pageSize.getWidth(), PH = pdf.internal.pageSize.getHeight(), M = 28, CW = PW - M * 2
      let y = M, page = 1
      const footer = () => { pdf.setFontSize(8); pdf.setTextColor(150); pdf.text(String(page), PW / 2, PH - 14, { align: 'center' }) }
      const blocks = Array.from(sheet.current.querySelectorAll<HTMLElement>('[data-pdf-block]'))
      for (const b of blocks) {
        const cv = await html2canvas(b, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, onclone: doc => doc.documentElement.classList.add('pdf-capture') })
        const h = (cv.height * CW) / cv.width
        const keepWithNext = b.dataset.pdfBlock === 'head'
        const need = keepWithNext ? h + 70 : h
        if (y + need > PH - M && y > M) { footer(); pdf.addPage(); page++; y = M }
        if (h <= PH - M * 2) {
          pdf.addImage(cv.toDataURL('image/jpeg', 0.9), 'JPEG', M, y, CW, h); y += h + 4
        } else {
          // 很長的區塊：切成多頁
          const sliceH = Math.floor(((PH - M * 2) * cv.width) / CW)
          for (let sy = 0; sy < cv.height; sy += sliceH) {
            const part = document.createElement('canvas'); part.width = cv.width; part.height = Math.min(sliceH, cv.height - sy)
            part.getContext('2d')!.drawImage(cv, 0, sy, cv.width, part.height, 0, 0, cv.width, part.height)
            const ph = (part.height * CW) / cv.width
            if (y + ph > PH - M && y > M) { footer(); pdf.addPage(); page++; y = M }
            pdf.addImage(part.toDataURL('image/jpeg', 0.9), 'JPEG', M, y, CW, ph); y += ph + 4
          }
        }
      }
      footer()
      const r = await saveFile(fileBase(trip) + '.pdf', pdf.output('blob'), 'application/pdf')
      toast(r === 'saved' ? '已匯出 PDF' : r === 'declined' ? '已取消下載' : '這裡無法下載檔案，請改用「列印」存成 PDF', r === 'saved' ? 'ok' : 'bad')
    } catch (e) {
      console.error(e); toast('PDF 產生失敗，請改用「列印」存成 PDF', 'bad')
    } finally { if (wrap.current) wrap.current.style.zoom = String(zoom); setBusy(false) }
  }

  return (
    <>
      <div className="print:hidden">
        <AppHeader title={`匯出 PDF・${trip.meta.name}`} right={<>
          <Button variant="outline" onClick={() => { try { window.print() } catch { toast('這裡無法列印', 'bad') } }} className="px-3"><Printer /><span className="hidden sm:inline">列印</span></Button>
          <Button onClick={download} disabled={busy || (withPhoto && !!photoProg)} className="px-3">{busy ? <Loader2 className="animate-spin" /> : <Download />}下載 PDF</Button>
        </>} />
        <div className="mx-auto flex max-w-[860px] flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm">
          <label className="inline-flex items-center gap-2"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={withAlt} onChange={e => setWithAlt(e.target.checked)} />包含備案</label>
          <label className="inline-flex items-center gap-2"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={withNote} onChange={e => setWithNote(e.target.checked)} />包含備註</label>
          {hasGoogleKey && <label className="inline-flex items-center gap-2"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={withPhoto} onChange={e => setWithPhoto(e.target.checked)} />景點・餐廳照片</label>}
          {withPhoto && photoProg && <span className="text-xs text-mute" role="status">照片載入中 {photoProg[0]}/{photoProg[1]}</span>}
          <Link to={`/trip/${trip.id}`} className="ml-auto text-primary hover:underline">回到行程</Link>
        </div>
      </div>
      <div ref={wrap} style={{ zoom }} className="pb-10 print:overflow-visible print:p-0">
        <div ref={sheet} style={SHEET_VARS} className="pdf-sheet mx-auto w-[794px] bg-white px-[40px] py-[36px] text-[13px] leading-relaxed text-[#1d1d1b] shadow-[0_2px_20px_rgba(0,0,0,.12)] print:w-auto print:px-0 print:py-0 print:shadow-none">
          <Sheet trip={trip} withAlt={withAlt} withNote={withNote} photos={withPhoto ? photos : {}} />
        </div>
      </div>
    </>
  )
}

function Sheet({ trip, withAlt, withNote, photos }: { trip: Trip; withAlt: boolean; withNote: boolean; photos: Record<string, string> }) {
  const n = dayCount(trip), all = rows(trip), c = costs(trip), cur = trip.content.currency
  const hidden = new Set(trip.hiddenChecks ?? [])
  const checks = [...trip.content.checklist.filter(x => !hidden.has(x.id)), ...trip.extraChecks]
  return (
    <>
      <section data-pdf-block="title" className="grid grid-cols-[1fr_300px] gap-6 pb-4">
        <div>
          <p className="text-[11px] tracking-[0.2em] text-[var(--mute)]">TABI LOG</p>
          <h1 className="mt-1 font-serif text-[30px] font-semibold leading-tight">{trip.meta.name}</h1>
          <p className="num mt-1 text-[var(--mute)]">{dateRange(trip.meta.startDate, n)}</p>
          <p className="mt-1">{trip.meta.origin && `${trip.meta.origin} 出發・`}{trip.people} 人</p>
          <div className="mt-4">
            <p className="text-[11px] text-[var(--mute)]">每人預估花費</p>
            <p className="num font-serif text-[26px] leading-tight">{money(c.pp, cur)}<span className="ml-2 text-[13px] text-[var(--mute)]">全團 {money(c.total, cur)}</span></p>
            <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-[var(--soft)]">
              {KIND_ORDER.map(k => c.by[k] > 0 && <span key={k} style={{ width: `${(c.by[k] / Math.max(c.pp, 1)) * 100}%`, background: COL[k] }} />)}
            </div>
            <p className="num mt-1.5 flex flex-wrap gap-x-3 text-[11px] text-[var(--mute)]">
              {KIND_ORDER.map(k => <span key={k} className="inline-flex items-center gap-1"><span style={{ color: COL[k] }}>●</span>{KIND_LABEL[k]} {money(c.by[k], cur)}</span>)}
            </p>
          </div>
        </div>
        <div className="rounded-lg bg-[var(--soft)]"><HandMap trip={trip} /></div>
      </section>

      {Array.from({ length: n }, (_, d) => {
        const dt = dayDate(trip.meta.startDate, d)
        const info = trip.content.days[d] ?? { title: '', tips: [] }
        const ed = trip.dayEdits[d] ?? {}
        const title = ed.title ?? info.title
        const night = ed.night ?? info.night
        const list = all.filter(r => r.day === d && !r.skipped)
        return (
          <div key={d}>
            <section data-pdf-block="head" className="mt-5 flex items-baseline gap-3 border-b-2 border-[var(--ink)] pb-1.5">
              <span className="num font-serif text-[20px] font-semibold">{fmtShort(dt) || `Day ${d + 1}`}</span>
              <span className="text-[var(--mute)]">{fmtWeek(dt)}・Day {d + 1}</span>
              <span className="font-serif text-[16px]">{title}</span>
              <span className="ml-auto whitespace-nowrap text-[11px] text-[var(--mute)]">
                {MODE_LABEL[modeOf(trip, d)]}{info.sunrise && `・日出 ${info.sunrise}`}{info.sunset && `・日落 ${info.sunset}`}{night && `・住 ${night}`}
              </span>
            </section>
            {!!info.tips.length && <p data-pdf-block="tip" className="py-1.5 text-[11px] leading-normal text-[var(--info)]">提醒：{info.tips.join('；')}</p>}
            {list.map(r => {
              const o = r.opt
              const alts = withAlt && !r.entry.confirmed ? r.options.filter(x => x.id !== o?.id) : []
              return (
                <section key={r.entry.id} data-pdf-block="item" className={`grid ${photos[r.entry.id] ? 'grid-cols-[58px_1fr_150px]' : 'grid-cols-[58px_1fr_96px]'} gap-3 border-b border-[var(--line)] py-2.5`}>
                  <div className="num font-serif text-[15px] leading-tight">
                    {r.time}
                    {r.kind === 'transport' && o?.arrive && <span className="block text-[12px] text-[var(--mute)]">↓ {o.arrive}</span>}
                  </div>
                  <div>
                    <p className="text-[10px] text-[var(--mute)]"><span style={{ color: COL[r.kind] }}>●</span> {KIND_SHORT[r.kind]}</p>
                    <p className="font-serif text-[15px] font-semibold leading-snug">{r.title}{r.entry.confirmed && <span className="ml-2 text-[11px] font-normal text-[var(--ok)]">✓ 已確定</span>}</p>
                    {r.name !== r.title && <p>{r.name}{o?.sub && <span className="text-[var(--mute)]">・{o.sub}</span>}</p>}
                    {o?.summary && <p className="text-[12px] text-[var(--mute)]">{o.summary}</p>}
                    {r.entry.custom?.detail && <p className="text-[12px] text-[var(--mute)]">{r.entry.custom.detail}</p>}
                    <p className="text-[11px] text-[var(--mute)]">
                      {[o?.duration, o?.hours && `營業 ${o.hours}`, o?.rating?.score && `評分 ${o.rating.score}${o.rating.source ? `（${o.rating.source}）` : ''}`].filter(Boolean).join('・')}
                    </p>
                    {o?.status && <p className="text-[11px]" style={{ color: `var(--${o.status.tone === 'off' ? 'mute' : o.status.tone})` }}>● {o.status.label}</p>}
                    {!!alts.length && <p className="mt-0.5 text-[11px] text-[var(--mute)]">備案：{alts.map(a => a.name + (a.cost ? `（${money(a.cost.amount, cur)}${a.cost.per === 'group' ? '／全團' : ''}）` : '')).join('、')}</p>}
                    {withNote && r.entry.note && <p className="mt-0.5 text-[12px]">備註：{r.entry.note}</p>}
                  </div>
                  <div className="text-right">
                    {money(r.costPP, cur)}<span className="text-[10px] text-[var(--mute)]"> /人</span>
                    {r.entry.actual != null && <span className="block text-[10px] text-[var(--ok)]">{r.kind === 'hotel' ? '實際' : '自訂'}</span>}
                    {photos[r.entry.id] && <img src={photos[r.entry.id]} alt="" className="ml-auto mt-1.5 aspect-[3/2] w-[150px] rounded object-cover" />}
                  </div>
                </section>
              )
            })}
            {!list.length && <p data-pdf-block="item" className="py-3 text-[var(--mute)]">這天沒有項目</p>}
          </div>
        )
      })}

      {!!checks.length && (
        <section data-pdf-block="checks" className="mt-6">
          <h2 className="border-b-2 border-[var(--ink)] pb-1.5 font-serif text-[18px] font-semibold">待預約</h2>
          <ul className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1">
            {checks.map(x => (
              <li key={x.id} className="flex gap-2"><span className="mt-[3px] inline-grid size-3.5 shrink-0 place-items-center rounded-sm border border-[var(--ink)] text-[10px] leading-none">{trip.checks[x.id] ? '✓' : ''}</span>
                <span>{x.label}{(x as { due?: string }).due && <span className="text-[var(--mute)]">・{(x as { due?: string }).due}</span>}</span></li>
            ))}
          </ul>
        </section>
      )}
      <p data-pdf-block="foot" className="mt-6 text-center text-[10px] text-[var(--mute)]">たびログ・{new Date().toLocaleDateString('zh-TW')} 匯出</p>
    </>
  )
}

/** 取得地點照片並轉成 data URL（PDF 內嵌用，避免跨網域圖片無法輸出） */
async function photoDataUrl(q: string, near?: Place): Promise<string | null> {
  try {
    const info = await fetchPhotos(q, near)
    const src = info?.photos[0]?.url
    if (!src) return null
    let direct = src
    try {
      const u = new URL(src)
      if (u.hostname === 'places.googleapis.com') {
        u.searchParams.set('skipHttpRedirect', 'true')
        if (!u.searchParams.get('key') && MAPS_KEY) u.searchParams.set('key', MAPS_KEY)
        const j = await (await fetch(u.toString())).json()
        if (j.photoUri) direct = j.photoUri
      }
    } catch { /* 用原網址 */ }
    const img = new Image(); img.crossOrigin = 'anonymous'
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('img')); img.src = direct })
    const W = 480, H = 320, cv = document.createElement('canvas'); cv.width = W; cv.height = H
    const ctx = cv.getContext('2d')!
    const s = Math.max(W / img.naturalWidth, H / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h)
    return cv.toDataURL('image/jpeg', 0.82)
  } catch { return null }
}
