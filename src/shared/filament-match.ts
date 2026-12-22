// Reconoce si un filamento leído de una impresión (tipo + color) ya está en el inventario
// y, si no lo está, propone la bobina que se añadiría tomando los datos del catálogo.
import type { CatalogBrand, CatalogColor, Spool } from './types'

/** Distancia RGB máxima para considerar que una bobina del inventario es ese filamento. */
export const KNOWN_COLOR_DISTANCE = 60
/** Distancia RGB máxima para tomar nombre, marca y temperaturas de un color del catálogo. */
const CATALOG_COLOR_DISTANCE = 30

export type NewSpool = Omit<Spool, 'id' | 'createdAt' | 'updatedAt'>

export function normalizeHex(hex?: string): string | undefined {
  const c = (hex ?? '').replace('#', '').trim()
  if (!/^[0-9a-fA-F]{6}/.test(c)) return undefined
  return '#' + c.slice(0, 6).toUpperCase()
}

function rgb(hex?: string): [number, number, number] | null {
  const h = normalizeHex(hex)
  if (!h) return null
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
}

export function colorDistance(a?: string, b?: string): number {
  const x = rgb(a)
  const y = rgb(b)
  if (!x || !y) return Infinity
  return Math.sqrt((x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2)
}

/**
 * Familia de un tipo de filamento. La impresora solo dice «PLA» aunque en el inventario ponga
 * «PLA+», «PLA Silk» o «PLA Matte»; los reforzados (PLA-CF, PETG-GF…) sí son otra cosa.
 */
export function typeFamily(type?: string): string {
  const t = (type ?? '').trim().toUpperCase()
  const m = /^(PLA|PETG|PCTG|PET|ABS|ASA|TPU|PVA|HIPS|PC|PA|PP)(?![A-Z])/.exec(t)
  if (!m) return t
  const fibre = /[-\s](CF|GF|AERO)\b/.exec(t)?.[1]
  return fibre ? `${m[1]}-${fibre}` : m[1]
}

export const sameType = (a?: string, b?: string): boolean => !a || !b || typeFamily(a) === typeFamily(b)

/** Clave para no preguntar dos veces por el mismo filamento. */
export function filamentKey(filament: { type?: string; color?: string }): string {
  return `${typeFamily(filament.type)}|${normalizeHex(filament.color) ?? ''}`
}

/** ¿El usuario ya dijo que este filamento (tal como lo describe la impresora) es esta bobina? */
export const wasTaught = (s: Spool, f: { type?: string; color?: string }): boolean =>
  !!normalizeHex(f.color) && !!s.amsReads?.includes(filamentKey(f))

/** ¿Puede ser esta bobina? Mismo tipo y color parecido, o porque el usuario ya la eligió para ese filamento. */
export const spoolFits = (s: Spool, f: { type?: string; color?: string }): boolean =>
  wasTaught(s, f) || (sameType(s.type, f.type) && (!normalizeHex(f.color) || colorDistance(s.colorHex, f.color) <= KNOWN_COLOR_DISTANCE))

/** Apunta que ese filamento es esta bobina y deja de atribuírselo a las demás. */
export function teachSpool(spools: Spool[], id: string, f: { type?: string; color?: string }, now = new Date().toISOString()): Spool[] {
  if (!normalizeHex(f.color)) return spools
  const key = filamentKey(f)
  return spools.map((s) => {
    if (s.id === id) return s.amsReads?.includes(key) ? s : { ...s, amsReads: [...(s.amsReads ?? []), key].slice(-12), updatedAt: now }
    return s.amsReads?.includes(key) ? { ...s, amsReads: s.amsReads.filter((k) => k !== key), updatedAt: now } : s
  })
}

/** Bobinas del inventario ordenadas por lo que se parecen a un filamento (para elegir «es esta»). */
export function closestSpools(f: { type?: string; color?: string; brand?: string }, spools: Spool[]): Spool[] {
  const d = (s: Spool): number => (normalizeHex(f.color) ? Math.min(500, colorDistance(s.colorHex, f.color)) : 0)
  return spools
    .filter((s) => !s.archived)
    .sort((a, b) =>
      Number(sameType(b.type, f.type)) - Number(sameType(a.type, f.type)) ||
      d(a) - d(b) ||
      Number(b.opened) - Number(a.opened) ||
      b.updatedAt.localeCompare(a.updatedAt))
}

/** true si alguna bobina activa del inventario puede ser ese filamento. Sin color no se puede saber: se da por conocido. */
export function isKnownFilament(filament: { type?: string; color?: string }, spools: Spool[]): boolean {
  if (!normalizeHex(filament.color)) return true
  // También cuenta una bobina que según el inventario está a 0 g: si sigue imprimiendo, es que aún le quedaba.
  return spools.some((s) => !s.archived && spoolFits(s, filament))
}

/** Bobina que se añadiría para un filamento desconocido: datos del catálogo si hay un color muy parecido. */
export function spoolFromCatalog(filament: { type?: string; color?: string }, catalog: CatalogBrand[]): NewSpool {
  const hex = normalizeHex(filament.color) ?? '#999999'
  const type = (filament.type || 'PLA').toUpperCase()
  let best: { brand: string; material: CatalogBrand['materials'][number]; name: string; d: number } | null = null
  for (const b of catalog) {
    // Las impresiones de Bambu Cloud suelen ser con filamento Bambu Lab: se prefiere a igualdad.
    const bias = /bambu/i.test(b.brand) ? -8 : 0
    for (const m of b.materials) {
      if (!sameType(m.type, type)) continue
      for (const c of m.colors) {
        const d = colorDistance(c.hex, hex) + bias
        if (!best || d < best.d) best = { brand: b.brand, material: m, name: c.name, d }
      }
    }
  }
  const fromCatalog = best && best.d <= CATALOG_COLOR_DISTANCE ? best : null
  const net = fromCatalog?.material.defaultNetWeight ?? 1000
  return {
    brand: fromCatalog?.brand ?? 'Sin marca',
    material: fromCatalog?.material.material ?? type,
    type,
    colorName: fromCatalog?.name ?? hex,
    colorHex: hex,
    netWeightG: net,
    remainingG: net,
    opened: true,
    openedDate: new Date().toISOString(),
    amsUnit: null,
    amsSlot: null,
    ...(fromCatalog ? { temp: { ...fromCatalog.material.temp } } : {}),
    notes: 'Añadida desde una impresión'
  }
}

/** Color del catálogo (hex publicado por el fabricante) que corresponde a una bobina, si se reconoce por marca, material y nombre. */
export function catalogColorFor(spool: Pick<Spool, 'brand' | 'material' | 'colorName'>, catalog: CatalogBrand[]): CatalogColor | undefined {
  const n = (x: string): string => x.trim().toLowerCase()
  const brand = catalog.find((b) => n(b.brand) === n(spool.brand))
  const mat = brand?.materials.find((m) => n(m.material) === n(spool.material))
  return mat?.colors.find((c) => n(c.name) === n(spool.colorName))
}
