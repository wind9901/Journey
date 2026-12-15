import { Link } from 'react-router-dom'
import { House } from 'lucide-react'
import { SyncButton } from './SyncButton'
import { ThemeButton } from './ThemeButton'
export function AppHeader({ title, sub, right, below, home = true, brand, compact }: { title: string; sub?: string; right?: React.ReactNode; below?: React.ReactNode; home?: boolean; brand?: boolean; compact?: boolean }) {
  return (
    <header className="app-header glass sticky top-0 z-40 border-b border-line">
      <div className="mx-auto flex h-14 max-w-[1320px] items-center gap-2 pl-[max(12px,env(safe-area-inset-left))] pr-[max(12px,env(safe-area-inset-right))] sm:h-16 sm:gap-3 sm:px-6">
        {home && <Link to="/" aria-label="首頁" className="grid h-10 w-10 shrink-0 place-items-center rounded-md hover:bg-soft"><House className="size-5" aria-hidden /></Link>}
        <div className="min-w-0 flex-1">
          {brand && <p className="wordmark text-[13px] leading-none">たびログ</p>}
          <h1 className="app-title overflow-hidden text-ellipsis whitespace-nowrap pt-1 text-lg sm:text-xl">{title}</h1>
          {sub && <p className="num truncate text-xs text-mute">{sub}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <div className={compact ? 'hidden items-center gap-1 sm:flex' : 'contents'}>
            <ThemeButton />
            {import.meta.env.VITE_ROUTER !== 'memory' && <SyncButton />}
          </div>
          {right}
        </div>
      </div>
      {below}
    </header>
  )
}
