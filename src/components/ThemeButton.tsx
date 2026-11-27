import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme, type ThemeMode } from '@/lib/theme'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
const OPTS: [ThemeMode, string, typeof Sun][] = [['system', '跟隨系統', Monitor], ['light', '淺色', Sun], ['dark', '深色', Moon]]
export function ThemeButton() {
  const { mode, set } = useTheme()
  const Cur = OPTS.find(o => o[0] === mode)![2]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`主題：${OPTS.find(o => o[0] === mode)![1]}`} title="主題"><Cur /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {OPTS.map(([m, l, I]) => (
          <DropdownMenuItem key={m} onSelect={() => set(m)} aria-checked={mode === m} role="menuitemradio" className={mode === m ? 'font-medium text-primary' : ''}>
            <I />{l}{mode === m && <span className="ml-auto text-xs">✓</span>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
