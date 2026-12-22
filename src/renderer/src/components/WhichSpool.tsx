import React from 'react'
import { Check, Plus } from 'lucide-react'
import { useData } from '../state'
import { ColorSwatch } from './bits'
import { closestSpools, sameType } from '../../../shared/filament-match'

/**
 * «¿Qué bobina es?»: para un filamento que la impresora tiene cargado y la app no reconoce.
 * Primero ofrece las bobinas del inventario; añadir una nueva es la última opción.
 */
export function WhichSpool({ filament, compact, onPick, onNew }: {
  filament: { type?: string; color?: string }
  compact?: boolean
  onPick: (spoolId: string) => void
  /** Sin esto no se ofrece «es una bobina nueva» (la impresora aún no sabe qué filamento es). */
  onNew?: () => void
}): React.JSX.Element {
  const { data } = useData()
  // Las que ya están en otra ranura se pueden elegir, pero no se proponen.
  const all = closestSpools(filament, data.spools)
  const best = filament.type && filament.color ? all.find((s) => s.amsSlot == null && sameType(s.type, filament.type)) : undefined
  const g = (n: number): string => `${Math.round(n)} g`
  return (
    <div className={`w-full space-y-1.5 ${compact ? 'mt-2' : ''}`}>
      {best && !compact && (
        <button className="btn-primary w-full py-1.5 px-2 text-xs justify-start text-left" onClick={() => onPick(best.id)}>
          <Check size={13} className="shrink-0" />
          <ColorSwatch hex={best.colorHex} size={16} />
          <span className="min-w-0 truncate">Es mi {best.brand} {best.colorName} ({g(best.remainingG)})</span>
        </button>
      )}
      {all.length > 0 && (
        <select className="input py-1.5 px-2 text-xs" aria-label="Elegir la bobina de esta ranura" value="" onChange={(e) => { if (e.target.value) onPick(e.target.value) }}>
          <option value="">{compact || !best ? '¿Qué bobina es?' : 'Es otra de mi inventario…'}</option>
          {all.map((s) => <option key={s.id} value={s.id}>{s.brand} {s.material} · {s.colorName} ({g(s.remainingG)})</option>)}
        </select>
      )}
      {onNew && !compact && (
        <button className={`${all.length ? 'btn-ghost' : 'btn-primary'} w-full py-1 px-2 text-xs`} onClick={onNew}><Plus size={12} /> Es una bobina nueva</button>
      )}
    </div>
  )
}
