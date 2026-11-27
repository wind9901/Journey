import * as React from 'react'
import * as D from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
export const Dialog = D.Root
export const DialogTrigger = D.Trigger
export const DialogClose = D.Close
export function DialogContent({ className, children, title, description, ...p }: React.ComponentProps<typeof D.Content> & { title: string; description?: string }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px]" />
      <D.Content
        className={cn('fixed left-1/2 top-1/2 z-50 grid max-h-[92vh] w-[calc(100vw-24px)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-lg border border-line bg-solid p-5 shadow-xl sm:p-6', className)}
        {...p}
      >
        <div className="pr-8">
          <D.Title className="font-serif text-xl">{title}</D.Title>
          {description ? <D.Description className="mt-1 text-sm text-mute">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
        </div>
        {children}
        <D.Close className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-md hover:bg-soft" aria-label="關閉"><X className="size-4" /></D.Close>
      </D.Content>
    </D.Portal>
  )
}
