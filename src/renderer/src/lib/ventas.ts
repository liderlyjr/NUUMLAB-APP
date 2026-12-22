import { BASE_FORM, NUEVOS, calcular, num, type CalcState, type Perfil, type Producto } from './calc'
import type { Spool } from '../../../shared/types'
import { leerVentas, type Venta } from '../../../shared/ventas'

/** Datos con los que se abre una venta nueva (desde la calculadora, un pedido…). */
export type VentaNueva = Partial<Omit<Venta, 'id' | 'creado' | 'updatedAt'>>

/** Lleva a Ventas con el formulario ya relleno. */
export const apuntarVenta = (v: VentaNueva): void => void window.dispatchEvent(new CustomEvent('nuum:new-sale', { detail: v }))

/** Precio de la luz que usa la calculadora: el automático leído hoy o el del perfil. */
function precioLuz(p: Perfil): number {
  if (p.luzModo === 'auto' && (p.moneda || 'EUR') === 'EUR') {
    try { const l = JSON.parse(localStorage.getItem('nuum-calc-luz') || 'null') as { eurKwh?: number } | null; if (l?.eurKwh) return l.eurKwh } catch { /* manual */ }
  }
  return num(p.kwh)
}

/** €/kg de un material de la calculadora: una bobina, la media de un tipo, los colores de un 3MF o el del perfil. */
export function precioMaterial(material: string | undefined, spools: Spool[], p: Perfil): number {
  if (material?.startsWith('mix:')) return Number(material.slice(4)) || num(p.pkg)
  const de = material?.startsWith('spool:') ? spools.filter((s) => 'spool:' + s.id === material)
    : material?.startsWith('type:') ? spools.filter((s) => 'type:' + (s.type || '—') === material) : []
  const con = de.filter((s) => s.priceEUR && s.netWeightG)
  const g = con.reduce((a, s) => a + s.netWeightG, 0)
  return g ? (con.reduce((a, s) => a + s.priceEUR!, 0) / g) * 1000 : num(p.pkg)
}

/** Precio de un producto guardado con el perfil elegido, para `q` unidades (o las que tenga guardadas). */
export function precioProducto(prod: Producto, calc: CalcState, spools: Spool[], q?: number): { r: ReturnType<typeof calcular>; q: number; p: Perfil } | null {
  const p = calc.perfiles.find((x) => x.id === calc.actual) ?? calc.perfiles[0]
  if (!p) return null
  const f = { ...BASE_FORM, ...NUEVOS, ...prod }
  const n = q ?? Math.max(1, Math.round(num(f.cantidad)) || 1)
  try {
    return { r: calcular({ f, p, kwh: precioLuz(p), pkg: precioMaterial(f.material, spools, p) }, n), q: n, p }
  } catch {
    return null
  }
}

/** Lo que una cuenta de la calculadora pone en la venta. */
export const deCalculo = (r: ReturnType<typeof calcular>, q: number): VentaNueva => ({
  cantidad: q,
  cobrado: r.total,
  iva: r.iva,
  gastos: Math.round(r.envio * 100) / 100,
  costeEstimado: Math.round(r.coste * q * 100) / 100,
  filamentoEstimado: Math.round(r.mat * q * 100) / 100
})

/** Cambia las ventas partiendo siempre de lo último guardado (puede haber llegado algo del otro PC). */
export async function cambiarVentas(fn: (v: Venta[]) => Venta[]): Promise<Venta[] | null> {
  const ventas = fn(leerVentas(await window.api.salesLoad()).ventas)
  return (await window.api.salesSave({ ventas })) ? ventas : null
}
