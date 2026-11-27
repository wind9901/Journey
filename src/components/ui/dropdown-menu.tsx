import * as React from 'react'
import * as M from '@radix-ui/react-dropdown-menu'
import { cn } from '@/lib/utils'
export const DropdownMenu = M.Root
export const DropdownMenuTrigger = M.Trigger
export function DropdownMenuContent({ className, ...p }: React.ComponentProps<typeof M.Content>) {
  return <M.Portal><M.Content sideOffset={6} align="end" className={cn('z-50 min-w-[170px] rounded-md border border-line bg-card p-1 shadow-lg', className)} {...p} /></M.Portal>
}
export function DropdownMenuItem({ className, ...p }: React.ComponentProps<typeof M.Item>) {
  return <M.Item className={cn('flex h-10 cursor-pointer select-none items-center gap-2 rounded-sm px-3 text-sm outline-none data-[highlighted]:bg-soft [&_svg]:size-4', className)} {...p} />
}
