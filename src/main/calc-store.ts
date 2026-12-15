// Perfiles y productos de la calculadora de precios.
// Se guardan junto al inventario en la carpeta de Drive (así se ven en los dos PC);
// si no hay carpeta elegida, en la carpeta de datos de este PC.
import { app } from 'electron'
import { dirname, join } from 'path'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { getSharedFile } from './store'

export const CALC_FILE_NAME = 'nuum-calculadora.json'

function calcFile(): string {
  const shared = getSharedFile()
  return join(shared ? dirname(shared) : app.getPath('userData'), CALC_FILE_NAME)
}
const localCopy = (): string => join(app.getPath('userData'), CALC_FILE_NAME)

export function loadCalc(): unknown {
  for (const f of [calcFile(), localCopy()]) {
    try {
      if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf-8'))
    } catch (e) {
      console.error('[calc] No se pudo leer', f, e)
    }
  }
  return null
}

export function saveCalc(state: unknown): boolean {
  const body = JSON.stringify(state, null, 1)
  let ok = false
  for (const f of new Set([calcFile(), localCopy()])) {
    try {
      writeFileSync(f, body, 'utf-8')
      ok = true
    } catch (e) {
      console.error('[calc] No se pudo guardar', f, e)
    }
  }
  return ok
}

/**
 * Precio medio de la luz (PVPC, €/kWh con impuestos) de los últimos 30 días, de Red Eléctrica.
 * El término PVPC de REE ya incluye peajes y cargos; se añaden impuesto eléctrico (5,11 %) e IVA (21 %).
 */
export async function fetchPvpc(): Promise<{ eurKwh: number; desde: string; hasta: string } | null> {
  const end = new Date()
  const start = new Date(end.getTime() - 30 * 864e5)
  const d = (x: Date): string => x.toISOString().slice(0, 10)
  const url = `https://apidatos.ree.es/es/datos/mercados/precios-mercados-tiempo-real?start_date=${d(start)}T00:00&end_date=${d(end)}T23:59&time_trunc=day`
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' } })
    if (!res.ok) return null
    const j = (await res.json()) as { included?: { type?: string; attributes?: { title?: string; values?: { value: number; datetime: string }[] } }[] }
    const pvpc = j.included?.find((x) => /pvpc/i.test(x.type ?? '') || /pvpc/i.test(x.attributes?.title ?? ''))
    const vals = pvpc?.attributes?.values ?? []
    if (!vals.length) return null
    const mwh = vals.reduce((a, v) => a + v.value, 0) / vals.length
    const eurKwh = Math.round((mwh / 1000) * 1.0511 * 1.21 * 1000) / 1000
    if (!(eurKwh >= 0.01 && eurKwh <= 1.5)) return null
    return { eurKwh, desde: vals[0].datetime.slice(0, 10), hasta: vals[vals.length - 1].datetime.slice(0, 10) }
  } catch (e) {
    console.error('[pvpc]', e)
    return null
  }
}
