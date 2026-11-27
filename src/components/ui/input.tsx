import * as React from 'react'
import { cn } from '@/lib/utils'
const base = 'w-full rounded-md border border-line bg-bg px-3 text-base placeholder:text-mute'
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) =>
  <input ref={ref} className={cn(base, 'h-11', className)} {...p} />)
Input.displayName = 'Input'
export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) =>
  <textarea ref={ref} className={cn(base, 'min-h-[80px] py-2 leading-relaxed', className)} {...p} />)
Textarea.displayName = 'Textarea'
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...p }, ref) =>
  <select ref={ref} className={cn(base, 'h-11 pr-8', className)} {...p} />)
Select.displayName = 'Select'
export function Label({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('text-sm text-mute', className)} {...p} />
}
