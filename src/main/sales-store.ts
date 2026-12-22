// Ventas de este PC. Se combinan con las de la cuenta igual que la calculadora (ver syncAccountData).
import { app } from 'electron'
import { join } from 'path'
import { copyFileSync, existsSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { leerVentas, type VentasState } from '../shared/ventas'

const file = (): string => join(app.getPath('userData'), 'nuum-ventas.json')

export function loadSales(): VentasState {
  const f = file()
  if (!existsSync(f)) return { ventas: [] }
  try {
    return leerVentas(JSON.parse(readFileSync(f, 'utf-8')))
  } catch (e) {
    console.error('[ventas] No se pudo leer', e)
    // Se guarda aparte lo que hubiera antes de que se escriba encima.
    try { copyFileSync(f, `${f}.ilegible`) } catch { /* no crítico */ }
    return { ventas: [] }
  }
}

export function saveSales(s: unknown): boolean {
  try {
    const tmp = `${file()}.tmp`
    writeFileSync(tmp, JSON.stringify(leerVentas(s), null, 1), 'utf-8')
    renameSync(tmp, file())
    return true
  } catch (e) {
    console.error('[ventas] No se pudo guardar', e)
    return false
  }
}
