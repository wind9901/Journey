import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
export function Confirm({ open, onOpenChange, title, body, confirmLabel = '確定', danger, onConfirm }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; body?: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} description={body} className="max-w-sm">
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
          <Button variant={danger ? 'danger' : 'default'} onClick={() => { onConfirm(); onOpenChange(false) }}>{confirmLabel}</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
