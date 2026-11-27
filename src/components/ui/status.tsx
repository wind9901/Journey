import { cn } from '@/lib/utils'
import type { Tone } from '@/lib/types'
const tones: Record<Tone, string> = {
  ok: 'tone-ok', warn: 'tone-warn', bad: 'tone-bad', info: 'tone-info', off: 'tone-off',
}
const dots: Record<Tone, string> = { ok: 'bg-ok', warn: 'bg-warn', bad: 'bg-bad', info: 'bg-info', off: 'bg-off' }
export function StatusPill({ tone, label, className }: { tone: Tone; label: string; className?: string }) {
  return (
    <span className={cn('inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs leading-5', tones[tone], className)}>
      <span className={cn('size-1.5 shrink-0 rounded-full', dots[tone])} aria-hidden />
      <span className="truncate">{label}</span>
    </span>
  )
}
