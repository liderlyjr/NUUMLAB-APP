// Perfiles y productos de la calculadora de precios.
// Se guardan junto al inventario en la carpeta de Drive (así se ven en los dos PC);
// si no hay carpeta elegida, en la carpeta de datos de este PC.
import { app, net } from 'electron'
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
  const conImpuestos = (mwh: number): number => Math.round((mwh / 1000) * 1.0511 * 1.21 * 1000) / 1000
  const ok = (v: number): boolean => v >= 0.01 && v <= 1.5

  // 1) REE datos abiertos: media diaria de 30 días; si no, por horas de la última semana.
  for (const [desde, trunc] of [[start, 'day'], [new Date(end.getTime() - 7 * 864e5), 'hour']] as const) {
    const url = `https://apidatos.ree.es/es/datos/mercados/precios-mercados-tiempo-real?start_date=${d(desde)}T00:00&end_date=${d(end)}T23:59&time_trunc=${trunc}`
    try {
      const res = await net.fetch(url, { headers: { Accept: 'application/json' } })
      if (!res.ok) { console.error('[pvpc] REE', trunc, res.status); continue }
      const j = (await res.json()) as { included?: { type?: string; id?: string; attributes?: { title?: string; values?: { value: number; datetime: string }[] } }[] }
      const pvpc = j.included?.find((x) => /pvpc/i.test(`${x.type ?? ''} ${x.id ?? ''} ${x.attributes?.title ?? ''}`))
      const vals = (pvpc?.attributes?.values ?? []).filter((v) => Number.isFinite(v.value))
      if (!vals.length) continue
      const eurKwh = conImpuestos(vals.reduce((a, v) => a + v.value, 0) / vals.length)
      if (ok(eurKwh)) return { eurKwh, desde: vals[0].datetime.slice(0, 10), hasta: vals[vals.length - 1].datetime.slice(0, 10) }
    } catch (e) {
      console.error('[pvpc] REE', trunc, e)
    }
  }

  // 2) ESIOS (archivo público del PVPC de cada día, sin clave): media de los últimos 7 días.
  const precios: number[] = []
  let primero = '', ultimo = ''
  for (let i = 0; i < 7; i++) {
    const dia = d(new Date(end.getTime() - i * 864e5))
    try {
      const res = await net.fetch(`https://api.esios.ree.es/archives/70/download_json?locale=es&date=${dia}`, { headers: { Accept: 'application/json' } })
      if (!res.ok) continue
      const j = (await res.json()) as { PVPC?: Record<string, string>[] }
      for (const h of j.PVPC ?? []) {
        const t = String(h.PCB ?? h.GEN ?? '')
        const v = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
        if (Number.isFinite(v) && v > 0) precios.push(v)
      }
      if (j.PVPC?.length) { ultimo = ultimo || dia; primero = dia }
    } catch (e) {
      console.error('[pvpc] ESIOS', dia, e)
    }
  }
  if (precios.length) {
    const eurKwh = conImpuestos(precios.reduce((a, v) => a + v, 0) / precios.length)
    if (ok(eurKwh)) return { eurKwh, desde: primero, hasta: ultimo }
  }
  return null
}
