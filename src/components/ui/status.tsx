import { cn } from '@/lib/utils'
import type { Tone } from '@/lib/types'
const tones: Record<Tone, string> = {
  ok: 'tone-ok', warn: 'tone-warn', bad: 'tone-bad', info: 'tone-info', off: 'tone-off',
}
const dots: Record<Tone, string> = { ok: 'bg-ok', warn: 'bg-warn', bad: 'bg-bad', info: 'bg-info', off: 'bg-off' }
export function StatusPill({ tone, label, className, wrap }: { tone: Tone; label: string; className?: string; wrap?: boolean }) {
  return (
    <span className={cn('inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs leading-5', wrap && 'items-start rounded-2xl', tones[tone], className)}>
      <span className={cn('size-1.5 shrink-0 rounded-full', wrap && 'mt-[7px]', dots[tone])} aria-hidden />
      <span className={wrap ? "" : "truncate"}>{label}</span>
    </span>
  )
}
