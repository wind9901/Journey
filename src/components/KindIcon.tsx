import { BedDouble, Bus, Car, CarTaxiFront, Footprints, Landmark, Plane, TrainFront, UtensilsCrossed } from 'lucide-react'
import type { Icon, Kind } from '@/lib/types'
export function KindIcon({ kind, icon, className = 'size-4' }: { kind: Kind; icon?: Icon; className?: string }) {
  if (kind === 'transport') {
    const M = { train: TrainFront, bus: Bus, car: Car, plane: Plane, taxi: CarTaxiFront, walk: Footprints }[icon ?? 'car'] ?? Car
    return <M className={className} aria-hidden />
  }
  const M = kind === 'hotel' ? BedDouble : kind === 'meal' ? UtensilsCrossed : Landmark
  return <M className={className} aria-hidden />
}
