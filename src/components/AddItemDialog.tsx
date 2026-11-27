import { useState } from 'react'
import type { Kind, Trip } from '@/lib/types'
import { KIND_SHORT } from '@/lib/types'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { uid } from '@/lib/utils'

export function AddItemDialog({ open, onOpenChange, day, update, onAdded }: {
  open: boolean; onOpenChange: (o: boolean) => void; day: number; update: (fn: (t: Trip) => void) => void; onAdded: (id: string) => void
}) {
  const [f, setF] = useState({ title: '', time: '12:00', kind: 'sight' as Kind, place: '', coord: '', cost: '', detail: '' })
  const [err, setErr] = useState('')
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value })
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!f.title.trim()) return setErr('請填名稱')
    let lat: number | undefined, lon: number | undefined
    if (f.coord.trim()) {
      const m = f.coord.match(/(-?\d+(?:\.\d+)?)\s*[,，\s]\s*(-?\d+(?:\.\d+)?)/)
      if (!m || Math.abs(+m[1]) > 90 || Math.abs(+m[2]) > 180) return setErr('座標格式是「緯度, 經度」，例如 43.4330, 144.0965')
      lat = +m[1]; lon = +m[2]
    }
    const id = uid()
    update(t => {
      t.plan.push({ id, day, time: f.time || '12:00', skipped: false, note: '', sel: {},
        custom: { title: f.title.trim().slice(0, 120), kind: f.kind, detail: f.detail.slice(0, 600), cost: Math.max(0, Math.round(+f.cost || 0)), place: f.place.trim() || undefined, lat, lon } })
    })
    setF({ title: '', time: '12:00', kind: 'sight', place: '', coord: '', cost: '', detail: '' }); setErr('')
    onOpenChange(false); onAdded(id)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="新增項目" description={`加到第 ${day + 1} 天`}>
        <form onSubmit={submit} className="grid gap-3">
          <div className="grid gap-1"><Label htmlFor="ai-title">名稱</Label><Input id="ai-title" value={f.title} onChange={set('title')} required /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1"><Label htmlFor="ai-time">時間</Label><Input id="ai-time" type="time" value={f.time} onChange={set('time')} /></div>
            <div className="grid gap-1"><Label htmlFor="ai-kind">類型</Label>
              <Select id="ai-kind" value={f.kind} onChange={set('kind')}>{(Object.keys(KIND_SHORT) as Kind[]).map(k => <option key={k} value={k}>{KIND_SHORT[k]}</option>)}</Select></div>
          </div>
          <div className="grid gap-1"><Label htmlFor="ai-place">地點名稱</Label><Input id="ai-place" value={f.place} onChange={set('place')} placeholder="用來搜尋 Google 地圖" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1"><Label htmlFor="ai-coord">座標（選填）</Label><Input id="ai-coord" value={f.coord} onChange={set('coord')} placeholder="緯度, 經度" inputMode="decimal" /></div>
            <div className="grid gap-1"><Label htmlFor="ai-cost">每人費用</Label><Input id="ai-cost" type="number" min={0} inputMode="numeric" value={f.cost} onChange={set('cost')} /></div>
          </div>
          <div className="grid gap-1"><Label htmlFor="ai-detail">說明</Label><Textarea id="ai-detail" value={f.detail} onChange={set('detail')} /></div>
          {err && <p role="alert" className="text-sm text-bad">{err}</p>}
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => onOpenChange(false)}>取消</Button><Button type="submit">新增</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
