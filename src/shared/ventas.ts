// Ventas: lo que se cobró por cada pedido y lo que costó de verdad, para saber la ganancia real.
import type { AppData, PrintLogEntry } from './types'
import { entryCost, jobKey } from './print-job'
import { mergeList } from './calc-merge'

export interface Venta {
  id: string
  /** Pedido del panel de pedidos del que viene, si viene de uno. */
  pedidoId?: string
  titulo: string
  cliente?: string
  /** Día de la venta, AAAA-MM-DD. */
  fecha: string
  /** Para cuándo hay que entregarla, AAAA-MM-DD. */
  entrega?: string
  entregado?: boolean
  cantidad: number
  /** Total que paga el cliente (€), con envío e IVA si los lleva. */
  cobrado: number
  /** IVA incluido en lo cobrado (€): no es ganancia. */
  iva: number
  /** Lo que se queda la plataforma (Wallapop, Etsy…). */
  comision: number
  /** Envío, embalaje, extras… que pagas tú. */
  gastos: number
  /** Coste de fabricación según la calculadora (€), y qué parte de él es filamento. */
  costeEstimado: number
  filamentoEstimado: number
  /** Impresiones del historial con las que se hizo: su filamento sustituye al estimado. */
  impresiones: string[]
  pagado: boolean
  canal?: string
  notas?: string
  creado: string
  updatedAt: string
}

export interface VentasState { ventas: Venta[] }

export const CANALES = ['En persona', 'Instagram', 'WhatsApp', 'Wallapop', 'Etsy', 'Otro']

const c2 = (v: number): number => Math.round(v * 100) / 100

export interface CuentaVenta {
  /** Filamento gastado de verdad (o el estimado si no hay impresiones enlazadas). */
  filamento: number
  /** Luz, desgaste, extras y trabajo según la calculadora. */
  otros: number
  coste: number
  ganancia: number
  /** Ganancia sobre lo cobrado sin IVA (%). */
  margen: number
  /** El filamento sale de las impresiones reales. */
  real: boolean
  /** No hay ningún coste apuntado: la ganancia es solo lo cobrado. */
  sinCoste: boolean
}

export function cuentaVenta(v: Venta, data: Pick<AppData, 'printLog' | 'spools' | 'settings'>): CuentaVenta {
  const ids = new Set(v.impresiones)
  const hechas = data.printLog.filter((e) => ids.has(e.id))
  const real = hechas.length > 0
  const filamento = real
    ? hechas.reduce((a, e) => a + (entryCost(e, data.spools, data.settings.defaultPricePerKg ?? 0)?.costEUR ?? 0), 0)
    : v.filamentoEstimado
  const otros = Math.max(0, v.costeEstimado - v.filamentoEstimado)
  const coste = c2(filamento + otros + v.gastos + v.comision)
  const neto = v.cobrado - v.iva
  const ganancia = c2(neto - coste)
  return { filamento: c2(filamento), otros: c2(otros), coste, ganancia, margen: neto > 0 ? (ganancia / neto) * 100 : 0, real, sinCoste: !real && v.costeEstimado <= 0 }
}

export interface ResumenVentas { ventas: number; vendido: number; coste: number; ganancia: number; porCobrar: number; sinCobrar: number }

/** Totales de un mes (AAAA-MM), de un año (AAAA) o de siempre (''). Lo que falta por cobrar es siempre el total. */
export function resumenVentas(ventas: Venta[], data: Pick<AppData, 'printLog' | 'spools' | 'settings'>, periodo = ''): ResumenVentas {
  const r: ResumenVentas = { ventas: 0, vendido: 0, coste: 0, ganancia: 0, porCobrar: 0, sinCobrar: 0 }
  for (const v of ventas) {
    if (!v.pagado) { r.porCobrar += v.cobrado; r.sinCobrar++ }
    if (!v.fecha.startsWith(periodo)) continue
    const c = cuentaVenta(v, data)
    r.ventas++; r.vendido += v.cobrado; r.coste += c.coste; r.ganancia += c.ganancia
  }
  return { ...r, vendido: c2(r.vendido), coste: c2(r.coste), ganancia: c2(r.ganancia), porCobrar: c2(r.porCobrar) }
}

/** Días que faltan para una fecha AAAA-MM-DD (negativo = ya pasó). */
export function diasHasta(fecha: string | undefined, hoy = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha ?? '')
  if (!m) return null
  return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) / 864e5)
}

/** «hoy», «mañana», «en 5 días», «hace 2 días». */
export function textoPlazo(dias: number): string {
  if (dias === 0) return 'hoy'
  if (dias === 1) return 'mañana'
  if (dias === -1) return 'ayer'
  return dias > 0 ? `en ${dias} días` : `hace ${-dias} días`
}

/** Día de hoy en este PC, AAAA-MM-DD. */
export const hoyLocal = (d = new Date()): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const palabras = (t?: string): Set<string> =>
  new Set(jobKey(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/^(rev|con|para|por|los|las|una|the|v)\d*$/.test(w)))

/** Impresiones para elegir en una venta: primero las que se llaman parecido y luego las más recientes. */
export function impresionesParecidas(titulo: string, log: PrintLogEntry[], ocupadas: Set<string>): { entry: PrintLogEntry; parecida: boolean }[] {
  const w = palabras(titulo)
  return log
    .filter((e) => !ocupadas.has(e.id))
    .map((entry) => ({ entry, n: [...palabras(entry.taskName)].filter((x) => w.has(x)).length }))
    .sort((a, b) => b.n - a.n || +new Date(b.entry.date) - +new Date(a.entry.date))
    .map(({ entry, n }) => ({ entry, parecida: n > 0 }))
}

const esVenta = (v: unknown): v is Venta => !!v && typeof (v as Venta).id === 'string' && typeof (v as Venta).fecha === 'string'

/** Deja una lista de ventas sana venga de donde venga (archivo a medias, versión anterior…). */
export function leerVentas(x: unknown): VentasState {
  const list = (x as VentasState | null)?.ventas
  return {
    ventas: (Array.isArray(list) ? list : []).filter(esVenta).map((v) => ({
      ...v,
      titulo: v.titulo || 'Venta',
      cantidad: Number(v.cantidad) || 1,
      cobrado: Number(v.cobrado) || 0,
      iva: Number(v.iva) || 0,
      comision: Number(v.comision) || 0,
      gastos: Number(v.gastos) || 0,
      costeEstimado: Number(v.costeEstimado) || 0,
      filamentoEstimado: Number(v.filamentoEstimado) || 0,
      impresiones: Array.isArray(v.impresiones) ? v.impresiones : [],
      pagado: !!v.pagado
    }))
  }
}

/** Une las ventas de dos PCs; si la misma cambió en los dos, se queda la más reciente. */
export function mergeVentas(base: unknown, mine: unknown, theirs: unknown): VentasState {
  const b = leerVentas(base).ventas
  const m = leerVentas(mine).ventas
  const t = leerVentas(theirs).ventas
  const nuevas = new Map(t.map((v) => [v.id, v]))
  const enBase = new Map(b.map((v) => [v.id, JSON.stringify(v)]))
  const ventas = mergeList(b, m, t).map((v) => {
    const o = nuevas.get(v.id)
    const cambioAlli = o && JSON.stringify(o) !== enBase.get(v.id)
    return o && cambioAlli && o.updatedAt > v.updatedAt ? o : v
  })
  return { ventas: ventas.sort((x, y) => y.fecha.localeCompare(x.fecha) || y.creado.localeCompare(x.creado)) }
}
