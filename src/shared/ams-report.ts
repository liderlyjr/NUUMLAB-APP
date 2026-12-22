// Interpreta lo que la impresora manda del AMS por MQTT.
// Las X1 mandan siempre el estado completo, pero la A1 y la P1 solo lo que cambió desde el mensaje anterior:
// una ranura puede llegar sin tipo ni color porque no han cambiado, no porque esté vacía. Por eso cada
// mensaje se suma a lo que ya se sabía (antes se sustituía, y las demás bobinas «salían» del AMS).
import type { AmsTray } from './types'
import { normalizeHex } from './filament-match'

/* eslint-disable @typescript-eslint/no-explicit-any */
const has = (o: any, k: string): boolean => o[k] !== undefined && o[k] !== null
const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim().length ? v.trim() : undefined)
/** Los códigos de los chips a cero significan «sin chip». */
const chip = (v: unknown): string | undefined => (typeof v === 'string' && /[^0]/.test(v) ? v : undefined)
const temp = (v: unknown): number | undefined => (Number(v) > 0 ? Number(v) : undefined)

/** «FF6A13FF» (RGBA) → «#FF6A13». Un 00000000 es «sin color puesto», no negro. */
export function trayColor(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const c = raw.replace('#', '')
  if (c.length >= 8 && /^0{8}/.test(c)) return undefined
  return normalizeHex(c)
}

const emptyTray = (unit: number, slot: number): AmsTray => ({ unit, slot, empty: true, remainPercent: -1 })

function mergeTray(prev: AmsTray | undefined, unit: number, slot: number, t: any): AmsTray {
  // Solo el número de ranura (y como mucho su estado): no hay bobina.
  if (!Object.keys(t).some((k) => k !== 'id' && k !== 'state')) return has(t, 'state') && prev ? prev : emptyTray(unit, slot)
  const base = prev ?? emptyTray(unit, slot)
  const out: AmsTray = { ...base, unit, slot }
  if (has(t, 'tray_type')) out.type = text(t.tray_type)
  if (has(t, 'tray_sub_brands')) out.brand = text(t.tray_sub_brands)
  if (has(t, 'tray_color')) out.colorHex = trayColor(t.tray_color)
  if (has(t, 'remain')) out.remainPercent = Number.isFinite(Number(t.remain)) ? Number(t.remain) : -1
  if (has(t, 'tag_uid')) out.rfidUid = chip(t.tag_uid)
  if (has(t, 'tray_uuid')) out.spoolUuid = chip(t.tray_uuid)
  if (has(t, 'nozzle_temp_min')) out.nozzleMin = temp(t.nozzle_temp_min)
  if (has(t, 'nozzle_temp_max')) out.nozzleMax = temp(t.nozzle_temp_max)
  out.empty = !out.type
  return out
}

const key = (unit: number, slot: number): string => `${unit}-${slot}`

/** Estado de todas las ranuras tras un mensaje, o null si el mensaje no dice nada del AMS. */
export function mergeAmsReport(prev: AmsTray[], amsRoot: any): AmsTray[] | null {
  const units: any[] | null = Array.isArray(amsRoot?.ams) ? amsRoot.ams : null
  const bits = /^[0-9a-f]+$/i.test(String(amsRoot?.tray_exist_bits ?? '')) ? parseInt(String(amsRoot.tray_exist_bits), 16) : null
  if (!units && bits === null) return null
  const out = new Map(prev.map((t) => [key(t.unit, t.slot), t]))
  for (const u of units ?? []) {
    const unit = Number(u?.id ?? 0)
    for (const t of Array.isArray(u?.tray) ? u.tray : []) {
      const slot = Number(t?.id ?? 0)
      out.set(key(unit, slot), mergeTray(out.get(key(unit, slot)), unit, slot, t))
    }
  }
  if (bits !== null) {
    // Qué ranuras tienen bobina de verdad, sepa o no la impresora qué filamento es.
    for (const [k, t] of out) {
      if (t.unit > 3 || t.slot > 3) continue
      const there = ((bits >> (t.unit * 4 + t.slot)) & 1) === 1
      if (!there && !t.empty) out.set(k, emptyTray(t.unit, t.slot))
      else if (there && t.empty) out.set(k, { ...t, empty: false })
    }
  }
  const list = [...out.values()].map((t) => {
    const unset = !t.empty && (!t.type || !t.colorHex)
    if (!!t.unset === unset) return t
    const { unset: _u, ...rest } = t
    return unset ? { ...rest, unset } : rest
  })
  return list.length ? list.sort((a, b) => a.unit - b.unit || a.slot - b.slot) : null
}
