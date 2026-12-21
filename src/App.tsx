import { createHashRouter, createMemoryRouter, Outlet, RouterProvider, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { WidgetPage } from '@/pages/WidgetPage'
import { TripsPage } from '@/pages/TripsPage'
import { TripFormPage } from '@/pages/TripFormPage'
import { TripPage } from '@/pages/TripPage'
import { PrintPage } from '@/pages/PrintPage'
import { ReadPage } from '@/pages/ReadPage'
import { useStore } from '@/lib/store'
import { useToast } from '@/lib/toast'
import { cn } from '@/lib/utils'

function Layout() {
  const { warning, writeError, memoryOnly, dismissWarning } = useStore()
  const [offline, setOffline] = useState(!navigator.onLine)
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  const t = useToast()
  const loc = useLocation()
  useEffect(() => { window.scrollTo(0, 0); document.getElementById('main')?.focus({ preventScroll: true }) }, [loc.pathname])
  return (
    <>
      <a href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus() }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-fg">跳到主要內容</a>
      {offline && <div role="status" className="print:hidden tone-warn px-4 py-2 text-center text-sm">離線中・可查看與編輯行程，地圖與雲端同步暫停</div>}
      {warning && (
        <div role="alert" className="tone-warn flex items-start justify-between gap-3 px-4 py-3 text-sm sm:px-6">
          <span>{warning}</span>
          <button type="button" aria-label="關閉提示" onClick={dismissWarning} className="grid h-8 w-8 shrink-0 place-items-center rounded-md"><X className="size-4" /></button>
        </div>
      )}
      {writeError && <div role="alert" className="tone-bad px-4 py-3 text-sm sm:px-6">儲存失敗（瀏覽器空間可能已滿），最近的修改可能不會保留。請匯出 JSON 備份。</div>}
      <main id="main" tabIndex={-1} className="min-h-[70vh] outline-none"><Outlet /></main>
      {!loc.pathname.startsWith('/read') && <footer className="print:hidden border-t border-line px-4 py-6 text-center text-xs text-mute">
        {memoryOnly ? '目前在記憶體中運作，關閉頁面後修改不會保留。' : '行程儲存在此瀏覽器。請定期匯出完整備份或使用雲端同步。'}
      </footer>}
      <div aria-live="polite" className="print:hidden pointer-events-none fixed inset-x-0 bottom-5 z-[70] flex justify-center px-4">
        {t.msg && <div role={t.tone === 'bad' ? 'alert' : 'status'} className={cn('pointer-events-auto rounded-full px-4 py-2 text-sm shadow-lg', t.tone === 'bad' ? 'bg-bad text-white' : 'bg-ink text-bg')}>{t.msg}</div>}
      </div>
    </>
  )
}

const routes = [
  { path: '/', element: <Layout />, children: [
    { index: true, element: <TripsPage /> },
    { path: 'widget', element: <WidgetPage /> },
    { path: 'new', element: <TripFormPage key="new" /> },
    { path: 'edit/:id', element: <TripFormPage key="edit" /> },
    { path: 'trip/:id', element: <TripPage /> },
    { path: 'print/:id', element: <PrintPage /> },
    { path: 'read/:id', element: <ReadPage /> },
    { path: '*', element: <TripsPage /> },
  ] },
]
// GitHub Pages 用 hash 路由（網址可分享、重新整理不會 404）；Claude 網頁環境用記憶體路由
const router = import.meta.env.VITE_ROUTER === 'memory' ? createMemoryRouter(routes) : createHashRouter(routes)

export default function App() { return <RouterProvider router={router} /> }
