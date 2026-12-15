// Se importa lo primero en index.ts: antes de que store.ts lea sus archivos.
// La app se llamaba «Nuum Lab - Control de Filamento» y guardaba sus datos en otra carpeta.
// La primera vez que se abre «Nuum Lab» se copian esos datos para no perder ajustes
// (carpeta de Drive, impresora, sesión de Bambu, inventario de este PC).
import { app } from 'electron'
import { join } from 'path'
import { copyFileSync, existsSync, mkdirSync } from 'fs'

const FILES = ['filament-data.json', 'sync-config.json', 'catalog-cache.json', 'sync-conflicts.json', 'open-filament-catalog.json']
const OLD_DIRS = ['Nuum Lab - Control de Filamento', 'bambulab-filament-control']

function migrate(): void {
  try {
    const now = app.getPath('userData')
    if (existsSync(join(now, 'filament-data.json'))) return
    for (const name of OLD_DIRS) {
      const old = join(app.getPath('appData'), name)
      if (old === now || !existsSync(join(old, 'filament-data.json'))) continue
      mkdirSync(now, { recursive: true })
      for (const f of FILES) if (existsSync(join(old, f))) copyFileSync(join(old, f), join(now, f))
      console.log('[migrate] Datos copiados de', old)
      return
    }
  } catch (e) {
    console.error('[migrate]', e)
  }
}

migrate()
