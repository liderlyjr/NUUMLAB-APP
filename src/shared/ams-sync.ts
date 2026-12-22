// Relaciona lo que la impresora informa del AMS (ranura, tipo, color, RFID, % restante)
// con las bobinas del inventario, para que la app refleje solo qué hay cargado en cada ranura.
import type { AmsTray, Spool } from './types'
import { colorDistance, spoolFits, teachSpool, wasTaught } from './filament-match'

const asFilament = (t: AmsTray): { type?: string; color?: string } => ({ type: t.type, color: t.colorHex })
const fits = (s: Spool, t: AmsTray): boolean => spoolFits(s, asFilament(t))
const inSlot = (s: Spool, t: AmsTray): boolean => s.amsSlot === t.slot && (s.amsUnit ?? 0) === t.unit
const n = (x?: string): string => (x ?? '').trim().toLowerCase()

/** ¿Es esta bobina del inventario la que lee el AMS por RFID? (serie de bobina o cualquiera de sus dos chips) */
export function sameRfid(s: Spool, t: AmsTray): boolean {
  if (t.spoolUuid && s.rfidSpool) return s.rfidSpool === t.spoolUuid
  return Boolean(t.rfidUid && (s.rfidUid === t.rfidUid || s.rfidTags?.includes(t.rfidUid)))
}

/** Solo se descarta una bobina cuando ambas tienen número de serie Bambu y es distinto. */
const otherRfidSpool = (s: Spool, t: AmsTray): boolean => Boolean(s.rfidSpool && t.spoolUuid && s.rfidSpool !== t.spoolUuid)

/**
 * Gramos que dice el AMS, solo si es una medida útil. El 100 % (o 0 %) suele significar
 * "no lo sé" (bobina recién leída o la impresora no estima el restante), así que se ignora,
 * y nunca se suben gramos: el inventario (descontado impresión a impresión) manda.
 */
export function rfidGrams(s: Pick<Spool, 'netWeightG' | 'remainingG'>, pct?: number): number | null {
  if (pct === undefined || !(pct > 0 && pct < 100)) return null
  const g = Math.round((s.netWeightG * pct) / 100)
  return g < s.remainingG - 2 ? g : null
}

/**
 * Qué bobina del inventario hay en cada ranura (por id de bobina). Por este orden:
 * la que el usuario puso a mano, la que se reconoce por el chip, la que ya estaba ahí y la más parecida.
 */
export function matchTrays(spools: Spool[], trays: AmsTray[], useRfid: boolean): Map<string, AmsTray> {
  const claimed = new Map<string, AmsTray>()
  const done = new Set<AmsTray>()
  const loaded = trays.filter((t) => !t.empty)
  const active = spools.filter((s) => !s.archived)
  const pass = (find: (t: AmsTray) => Spool | undefined): void => {
    for (const t of loaded) {
      if (done.has(t)) continue
      const s = find(t)
      if (s) { claimed.set(s.id, t); done.add(t) }
    }
  }
  const free = (s: Spool): boolean => !claimed.has(s.id)
  pass((t) => active.find((s) => free(s) && s.amsPin && inSlot(s, t)))
  if (useRfid) pass((t) => (t.rfidUid || t.spoolUuid ? spools.find((s) => free(s) && sameRfid(s, t)) : undefined))
  // Sin tipo o color (la impresora aún lo está leyendo o no se lo han puesto) sigue la que estaba.
  pass((t) => active.find((s) => free(s) && inSlot(s, t) && (t.unset || fits(s, t)) && !(useRfid && otherRfidSpool(s, t))))
  pass((t) => {
    if (t.unset) return undefined
    const f = asFilament(t)
    // tray_sub_brands («PLA Matte») solo lo traen las bobinas Bambu: ayuda a distinguir dos del mismo color.
    const exact = (s: Spool): boolean => !!t.brand && n(s.material) === n(t.brand)
    return active
      .filter((s) => free(s) && fits(s, t) && !(useRfid && otherRfidSpool(s, t)))
      .sort((a, b) =>
        Number(wasTaught(b, f)) - Number(wasTaught(a, f)) ||
        Number(b.remainingG > 0) - Number(a.remainingG > 0) ||
        Number(b.opened) - Number(a.opened) ||
        Number(exact(b)) - Number(exact(a)) ||
        Number(Boolean(t.brand && n(b.brand).includes('bambu'))) - Number(Boolean(t.brand && n(a.brand).includes('bambu'))) ||
        colorDistance(a.colorHex, t.colorHex) - colorDistance(b.colorHex, t.colorHex) ||
        a.remainingG - b.remainingG)[0]
  })
  return claimed
}

/** Pone una bobina en una ranura a mano: manda sobre lo que crea la app, y se aprende para la próxima vez. */
export function placeInSlot(spools: Spool[], id: string, unit: number, slot: number, now = new Date().toISOString()): Spool[] {
  return spools.map((s) => {
    if (s.id === id) return { ...s, amsUnit: unit, amsSlot: slot, amsPin: true, updatedAt: now }
    if (s.amsSlot === slot && (s.amsUnit ?? 0) === unit) return { ...s, amsUnit: null, amsSlot: null, amsPin: undefined, updatedAt: now }
    return s
  })
}

/** Cuánto se guarda el sitio a una bobina puesta a mano en una ranura vacía antes de cargarla. */
const PIN_WAIT_MS = 30 * 60_000

export interface AmsSyncResult {
  spools: Spool[]
  changed: boolean
  /** Ranuras con filamento que no está en el inventario. */
  unknown: AmsTray[]
}

/**
 * useRfid: además de la ranura, usa el RFID de las bobinas Bambu para reconocerlas
 * y actualizar los gramos con el % que mide el AMS.
 */
export function syncAmsSpools(spools: Spool[], trays: AmsTray[], useRfid: boolean, now = new Date().toISOString()): AmsSyncResult {
  const units = new Set(trays.map((t) => t.unit))
  const claimed = matchTrays(spools, trays, useRfid)
  const taken = new Set(claimed.values())
  const unknown = trays.filter((t) => !t.empty && !taken.has(t))

  let changed = false
  // Lo que se eligió a mano: a partir de ahora ese filamento es esa bobina.
  let known = spools
  for (const s of spools) {
    const t = claimed.get(s.id)
    if (!s.amsPin || !t || t.unset) continue
    known = teachSpool(known, s.id, asFilament(t), now)
    // Si el chip estaba apuntado en otra bobina, era un error: ya se sabe de cuál es.
    if (useRfid) known = known.map((o) => (o.id !== s.id && sameRfid(o, t) ? { ...o, rfidUid: undefined, rfidSpool: undefined, rfidTags: undefined, updatedAt: now } : o))
  }
  if (known !== spools) changed = known.some((s, i) => s !== spools[i])
  const out = known.map((s) => {
    const t = claimed.get(s.id)
    if (t) {
      const patch: Partial<Spool> = {}
      if (s.amsUnit !== t.unit || s.amsSlot !== t.slot) { patch.amsUnit = t.unit; patch.amsSlot = t.slot }
      if (s.archived) patch.archived = false
      if (s.amsPin && !t.unset) {
        // La elección del usuario también corrige el chip que tuviera apuntado esta bobina.
        patch.amsPin = undefined
        if (useRfid && !sameRfid(s, t) && (t.rfidUid || t.spoolUuid)) { patch.rfidUid = t.rfidUid; patch.rfidSpool = t.spoolUuid; patch.rfidTags = undefined }
      }
      if (!s.opened) { patch.opened = true; patch.openedDate = now }
      if (useRfid && t.rfidUid && !('rfidUid' in patch)) {
        if (!s.rfidUid) patch.rfidUid = t.rfidUid
        else if (s.rfidUid !== t.rfidUid && !s.rfidTags?.includes(t.rfidUid)) patch.rfidTags = [...(s.rfidTags ?? []), t.rfidUid]
      }
      if (useRfid && t.spoolUuid && !s.rfidSpool && !('rfidSpool' in patch)) patch.rfidSpool = t.spoolUuid
      if (useRfid && (t.rfidUid || t.spoolUuid)) {
        const g = rfidGrams(s, t.remainPercent)
        if (g !== null) patch.remainingG = g
      }
      if (!Object.keys(patch).length) return s
      changed = true
      return { ...s, ...patch, updatedAt: now }
    }
    // Puesta a mano en una ranura todavía vacía: se espera a que la cargues en la impresora.
    if (s.amsPin && s.amsSlot != null && trays.some((x) => x.empty && inSlot(s, x)) && +new Date(now) - +new Date(s.updatedAt) < PIN_WAIT_MS) return s
    // Estaba en una ranura de un AMS que la impresora informa, pero ya no está ahí: vuelve a la estantería.
    if (s.amsSlot != null && units.has(s.amsUnit ?? 0)) {
      changed = true
      return { ...s, amsUnit: null, amsSlot: null, amsPin: undefined, updatedAt: now }
    }
    return s
  })
  return { spools: changed ? out : spools, changed, unknown }
}
