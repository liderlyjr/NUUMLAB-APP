import './migrate'
import { app, shell, BrowserWindow, ipcMain, dialog, Menu, Notification, session } from 'electron'
import { loadCalc, saveCalc, fetchPvpc } from './calc-store'
import { loadAccount, getAccount, refreshAccount, login as accountLogin, logout as accountLogout, onAccountChange, pullData, pushData, markPushed, askWhichCopy, ACCOUNT_WEB } from './account'
import { sharedView, LOCAL_SETTINGS } from '../shared/sync-merge'
import { mergeCalc } from '../shared/calc-merge'
import { mergeVentas } from '../shared/ventas'
import { loadSales, saveSales } from './sales-store'
import { getOrders, onOrders, watchOrdersWebview } from './orders-peek'
import { autoUpdater } from 'electron-updater'
import { join } from 'path'
import { writeFileSync, mkdirSync, existsSync } from 'fs'
import { loadData, saveData, getDataFilePath, getSyncStatus, setSyncFolder, readSharedFile, onExternalChange, sharedFileIn, onConflicts, clearConflicts, restoreBackup, backupFolder, readBackup, recordConflicts, namedBackup } from './store'
import { makeXlsx, makeReportHtml, makePdf } from './export'
import { makeLabelsHtml } from './labels'
import { buildTables } from '../shared/export-tables'
import { readPrintFile, recentStudioProjects } from './threemf'
import { applyMobileOps, MOBILE_FILE_PREFIX, type MobileFile } from '../shared/mobile-ops'
import { readdirSync, readFileSync, unlinkSync } from 'fs'
import { dirname } from 'path'
import { getSharedFile } from './store'
import { handlePrinterState, rememberCheckedJob, plannedFor } from './print-watch'
import { deductionsCost, deductionsForJob, newlyLow, trustedTray, type CheckResult, type JobFilament } from '../shared/print-job'
import { mergeData } from '../shared/sync-merge'
import { readStudioProfiles, findStudioPath } from './studio'
import { connectPrinter, connectCloud, disconnectPrinter, getAmsState, onAmsState, refreshPrinter } from './printer'
import { discoverPrinters } from './discover'
import { cloudLogin, cloudLoginCode, cloudTasks, cloudUid, cloudDevices } from './cloud'
import { mwSearch, mwColors, mwSearchBrowser } from './makerworld'
import { SEED_CATALOG } from '../shared/catalog'
import { getRemoteCatalog, getRemoteCatalogStatus, syncRemoteCatalog } from './remote-catalog'
import { isKnownFilament, filamentKey, spoolFromCatalog, normalizeHex, closestSpools, sameType, teachSpool } from '../shared/filament-match'
import type { AppData, SyncConflict, CatalogBrand, CloudTask, PrintLogEntry, PrinterSettings, Spool } from '../shared/types'

let mainWindow: BrowserWindow | null = null
let updateCheckInProgress = false

async function checkForAppUpdates(manual = false): Promise<void> {
  if (!app.isPackaged || updateCheckInProgress) return
  updateCheckInProgress = true
  try {
    const result = await autoUpdater.checkForUpdates()
    if (!result || result.isUpdateAvailable === false) {
      if (manual && mainWindow) {
        await dialog.showMessageBox(mainWindow, { type: 'info', title: 'Actualizaciones', message: 'Ya tienes la última versión de Nuum Lab.' })
      }
    }
  } catch (error) {
    console.error('[updater] No se pudo comprobar si hay actualizaciones:', error)
    if (manual && mainWindow) {
      await dialog.showMessageBox(mainWindow, { type: 'warning', title: 'Actualizaciones', message: 'No se pudo comprobar si hay actualizaciones. Revisa tu conexión a Internet.' })
    }
  } finally {
    updateCheckInProgress = false
  }
}

autoUpdater.autoDownload = false
autoUpdater.autoInstallOnAppQuit = true
autoUpdater.on('update-available', async (info) => {
  if (!mainWindow) return
  const answer = await dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: 'Actualización disponible',
    message: `Hay una nueva versión (${info.version}) de Nuum Lab.`,
    detail: '¿Quieres descargarla ahora? Tus datos, inventario y ajustes se conservarán.',
    buttons: ['Descargar', 'Más tarde'],
    defaultId: 0,
    cancelId: 1
  })
  if (answer.response === 0) {
    try { await autoUpdater.downloadUpdate() }
    catch (error) { console.error('[updater] Error descargando actualización:', error) }
  }
})
autoUpdater.on('update-downloaded', async (info) => {
  if (!mainWindow) return
  const answer = await dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: 'Actualización lista',
    message: `La versión ${info.version} ya está descargada.`,
    detail: 'Reinicia la aplicación para completar la instalación.',
    buttons: ['Reiniciar ahora', 'Después'],
    defaultId: 0,
    cancelId: 1
  })
  if (answer.response === 0) autoUpdater.quitAndInstall()
})
autoUpdater.on('error', (error) => console.error('[updater] Error:', error))


/** Datos del inventario que se guardan en la cuenta: sin los ajustes propios de este PC (sesión de Bambu, impresora…). */
const describeInventory = (d: AppData | null | undefined): string => {
  const n = d?.spools?.length ?? 0
  return `${n} bobina${n === 1 ? '' : 's'}`
}
const when = (iso?: string): string => (iso ? new Date(iso).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) : '')

let syncing = false
let syncAgain = false

// La cuenta es el almacén principal del inventario y la calculadora (la carpeta de Drive es opcional,
// solo una copia más). Cada PC guarda aquí lo último que sabe que hay en la cuenta ("base"), para
// combinar a tres bandas: lo de este PC, lo de la cuenta y lo que ambos tenían en común.
type CloudBase = { owner?: string; filamento?: AppData; calculadora?: unknown; ventas?: unknown }
const cloudBaseFile = (): string => join(app.getPath('userData'), 'nuum-nube-base.json')
function readCloudBase(): CloudBase {
  try { return existsSync(cloudBaseFile()) ? (JSON.parse(readFileSync(cloudBaseFile(), 'utf-8')) as CloudBase) : {} } catch { return {} }
}
function writeCloudBase(b: CloudBase): void {
  try { writeFileSync(cloudBaseFile(), JSON.stringify(b), 'utf-8') } catch (e) { console.error('[cuenta] base', e) }
}
/** JSON con las claves ordenadas: el servidor puede devolver los objetos en otro orden. */
const stable = (x: unknown): string => JSON.stringify(x ?? null, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v))
const sameData = (a: unknown, b: unknown): boolean => stable(a) === stable(b)
const isInventory = (x: unknown): x is AppData => !!x && Array.isArray((x as AppData).spools) && !!(x as AppData).settings
const hasInventory = (d: AppData): boolean => d.spools.length > 0 || d.printLog.length > 0

/** Trae la cuenta, combina con este PC y sube el resultado. Se llama cada 30 s y poco después de cada cambio. */
async function syncAccountData(firstLogin: boolean, force = false): Promise<void> {
  const acc = getAccount()
  if (!acc.user || acc.expired || acc.user.estado === 'papelera' || acc.user.alta === false) return
  if (syncing) { syncAgain = true; return }
  syncing = true
  try {
    const userId = acc.user.id
    const prevBase = readCloudBase()
    const otherAccount = !!prevBase.owner && prevBase.owner !== userId
    const nb: CloudBase = prevBase.owner === userId ? prevBase : { owner: userId }

    // ── Inventario ──
    const cloud = await pullData('filamento')
    // Se lee después de descargar: lo que cambies mientras tanto (o termine de imprimirse) no se pierde.
    let local = loadData()
    const cloudInv = isInventory(cloud?.payload) ? (cloud!.payload as AppData) : null
    let merged = local
    if (cloudInv) {
      if (!nb.filamento) {
        // Primera vez que este PC usa la cuenta como almacén: copia de los dos lados antes de tocar nada.
        namedBackup('antes-de-la-cuenta', { cuenta: cloudInv, esteEquipo: sharedView(local) })
        let pick: 'cloud' | 'local' | 'merge' = 'merge'
        // Si este PC traía el inventario de OTRA cuenta, no se mezclan: se pregunta.
        if (otherAccount && hasInventory(local) && !sameData(sharedView(local), cloudInv)) {
          pick = await askWhichCopy(mainWindow, 'un inventario de filamento', `${describeInventory(cloudInv)} (guardado en ${cloud?.device || 'otro PC'} el ${when(cloud?.updated)})`, `${describeInventory(local)} (de otra cuenta)`)
          local = merged = loadData()
        }
        if (pick === 'merge') merged = mergeData(null, local, cloudInv)
        else if (pick === 'cloud') {
          const settings = { ...local.settings, ...cloudInv.settings }
          for (const k of LOCAL_SETTINGS) (settings as unknown as Record<string, unknown>)[k] = local.settings[k]
          merged = { ...local, ...cloudInv, customCatalog: cloudInv.customCatalog ?? [], settings }
        }
      } else {
        const found: SyncConflict[] = []
        merged = mergeData(nb.filamento, local, cloudInv, found)
        recordConflicts(found, local, cloudInv)
      }
      if (JSON.stringify(merged) !== JSON.stringify(local)) persist(merged)
    }
    const invOut = sharedView(merged)
    if (force || !cloudInv || !sameData(invOut, cloudInv)) await pushData('filamento', invOut, true)
    else markPushed('filamento', invOut)
    nb.filamento = invOut

    // ── Calculadora ──
    const cloudCalc = await pullData('calculadora')
    const localCalc = loadCalc()
    const cloudPayload = cloudCalc?.payload ?? null
    let calcOut: unknown = localCalc
    if (cloudPayload) {
      if (nb.calculadora === undefined) namedBackup('calculadora-antes-de-la-cuenta', { cuenta: cloudPayload, esteEquipo: localCalc })
      calcOut = mergeCalc(nb.calculadora ?? null, localCalc, cloudPayload)
      if (!sameData(calcOut, localCalc)) {
        saveCalc(calcOut)
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('calc:changed')
      }
    }
    if (calcOut) {
      if (force || !cloudPayload || !sameData(calcOut, cloudPayload)) await pushData('calculadora', calcOut, true)
      else markPushed('calculadora', calcOut)
      nb.calculadora = calcOut
    }
    writeCloudBase(nb)

    // ── Ventas ── (en el registro «pedidos» de la cuenta, que hasta la 0.0.10 no se llegó a usar)
    const cloudRaw = (await pullData('pedidos'))?.payload as { ventas?: unknown } | null | undefined
    const cloudSales = Array.isArray(cloudRaw?.ventas) ? cloudRaw : null
    const localSales = loadSales()
    // Las ventas de otra cuenta que usó este PC no se mezclan con las de esta: se guardan en una copia.
    if (otherAccount && localSales.ventas.length) namedBackup('ventas-de-otra-cuenta', localSales)
    // Si la cuenta aún no tiene ventas no se usa la base: si no, parecería que se borraron allí.
    const salesOut = mergeVentas(cloudSales ? (nb.ventas ?? null) : null, otherAccount ? null : localSales, cloudSales)
    if (!sameData(salesOut, localSales)) {
      saveSales(salesOut)
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('sales:changed')
    }
    if (salesOut.ventas.length || cloudSales) {
      if (force || !sameData(salesOut, cloudSales)) await pushData('pedidos', salesOut, true)
      else markPushed('pedidos', salesOut)
    }
    nb.ventas = salesOut
    writeCloudBase(nb)
    if (firstLogin) console.log('[cuenta] primera sincronización hecha')
  } catch (e) {
    console.error('[cuenta] sync', e)
  } finally {
    syncing = false
    if (syncAgain) { syncAgain = false; scheduleAccountSync() }
  }
}

let syncTimer: ReturnType<typeof setTimeout> | null = null
/** Sincroniza unos segundos después de un cambio (agrupa varios cambios seguidos). */
function scheduleAccountSync(): void {
  if (syncTimer) clearTimeout(syncTimer)
  syncTimer = setTimeout(() => { syncTimer = null; void syncAccountData(false) }, 4000)
}

/** Guarda cambios hechos desde el proceso principal, avisa de poco stock y refresca la ventana. */
function persist(next: AppData): void {
  const prev = loadData()
  saveData(next)
  notifyLowStock(prev, next)
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('data:changed', next)
}

/** Aplica los cambios hechos desde la web móvil (archivos nuum-movil-*.json junto al inventario en Drive). */
function applyMobileInbox(): void {
  const shared = getSharedFile()
  if (!shared) return
  const dir = dirname(shared)
  let names: string[] = []
  try { names = readdirSync(dir).filter((f) => f.startsWith(MOBILE_FILE_PREFIX) && f.endsWith('.json')) } catch { return }
  if (!names.length) return
  let data = loadData()
  let total = 0
  const handled: string[] = []
  for (const name of names) {
    try {
      const file = JSON.parse(readFileSync(join(dir, name), 'utf-8')) as MobileFile
      const r = applyMobileOps(data, file.ops ?? [])
      data = r.data
      total += r.applied
      handled.push(name)
    } catch { /* Drive aún está escribiendo el archivo: se reintenta */ }
  }
  if (total > 0) {
    persist(data)
    notify('Cambios desde el móvil', `Se aplicaron ${total} cambio${total === 1 ? '' : 's'} hechos en la web móvil.`)
  } else if (handled.length) saveData(data)
  for (const name of handled) { try { unlinkSync(join(dir, name)) } catch { /* se borrará la próxima vez */ } }
}

function notify(title: string, body: string): void {
  try {
    if (Notification.isSupported()) new Notification({ title, body }).show()
  } catch (e) { console.warn('[notify]', e) }
}

/** Avisa cuando una bobina baja del umbral de poco stock (una sola vez, al cruzarlo). */
function notifyLowStock(prev: AppData, next: AppData): void {
  const threshold = next.settings.lowStockThreshold ?? 150
  const low = newlyLow(prev.spools, next.spools, threshold)
  if (!low.length) return
  const all = next.spools.filter((s) => !s.archived)
  const lines = low.map((s) => {
    const spare = all.some((o) => o.id !== s.id && o.remainingG > threshold && o.brand === s.brand && o.material === s.material && o.colorHex.toLowerCase() === s.colorHex.toLowerCase())
    return `${s.brand} ${s.colorName}: ${Math.round(s.remainingG)} g${spare ? ' (tienes otra de repuesto)' : ' · añadida a la lista de compra'}`
  })
  notify(low.length === 1 ? 'Queda poco filamento' : `Queda poco en ${low.length} bobinas`, lines.join('\n'))
}

function buildCatalog(): CatalogBrand[] {
  const data = loadData()
  // El catálogo comunitario amplía el catálogo semilla; los colores propios siempre se conservan.
  const merged = new Map<string, CatalogBrand>()
  const addBrand = (brand: CatalogBrand): void => {
    const key = brand.id || brand.brand.trim().toLowerCase()
    const nameKey = brand.brand.trim().toLowerCase()
    const existingEntry = [...merged.entries()].find(([id, value]) => id === key || value.brand.trim().toLowerCase() === nameKey)
    if (!existingEntry) {
      merged.set(key, { ...brand, materials: brand.materials.map((material) => ({ ...material, colors: [...material.colors] })) })
      return
    }
    const existing = existingEntry[1]
    for (const incoming of brand.materials) {
      const material = existing.materials.find((item) => item.material.trim().toLowerCase() === incoming.material.trim().toLowerCase() && item.type.trim().toLowerCase() === incoming.type.trim().toLowerCase())
      if (!material) { existing.materials.push({ ...incoming, colors: [...incoming.colors] }); continue }
      for (const color of incoming.colors) {
        if (!material.colors.some((item) => item.name.toLowerCase() === color.name.toLowerCase() && item.hex.toLowerCase() === color.hex.toLowerCase())) material.colors.push(color)
      }
    }
  }
  for (const brand of SEED_CATALOG) addBrand(brand)
  for (const brand of getRemoteCatalog()) addBrand(brand)
  for (const brand of data.customCatalog ?? []) addBrand(brand)
  return [...merged.values()].sort((a, b) => a.brand.localeCompare(b.brand))
}

/** Lo que gastó una impresión, sin fiarse de la ranura si desde entonces se cambió la bobina. */
const taskFilaments = (task: CloudTask, spools: Spool[]): CloudTask['filaments'] =>
  (task.filaments ?? []).map((f) => ({ ...f, trayIndex: trustedTray(f, spools, task.date) }))

const newId = (): string => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
const spoolName = (s: Pick<Spool, 'brand' | 'material' | 'colorName'>): string => `${s.brand} ${s.material} · ${s.colorName}`

/**
 * Pregunta de qué bobina salieron los filamentos que no se reconocen: una de las tuyas (lo más normal; la app
 * lo recuerda para la próxima vez) o una nueva. Devuelve lo que hay que hacer sobre el inventario del momento,
 * porque mientras se contesta pueden terminar impresiones o llegar cambios de otro PC.
 */
async function askUnknownFilaments(tasks: CloudTask[]): Promise<(d: AppData) => AppData> {
  const known = loadData().spools
  const unknown = new Map<string, { type?: string; color?: string; task: string }>()
  for (const task of tasks) {
    for (const f of taskFilaments(task, known)) {
      if (f.trayIndex === undefined && !isKnownFilament(f, known) && !unknown.has(filamentKey(f))) unknown.set(filamentKey(f), { type: f.type, color: f.color, task: task.title })
    }
  }
  const steps: ((d: AppData) => AppData)[] = []
  const catalog = unknown.size ? buildCatalog() : []
  for (const u of unknown.values()) {
    if (!mainWindow || mainWindow.isDestroyed()) break
    const mine = closestSpools(u, loadData().spools).filter((s) => sameType(s.type, u.type)).slice(0, 3)
    const proposal = spoolFromCatalog(u, catalog)
    const answer = await dialog.showMessageBox(mainWindow, {
      type: 'question',
      title: '¿De qué bobina salió?',
      message: `«${u.task}» usó ${u.type ?? 'un filamento'} ${normalizeHex(u.color) ?? ''} y no sé qué bobina es.`,
      detail: `${mine.length ? 'Si es una de las tuyas, elígela: se descuenta de ella y la próxima vez la reconozco sola.\n' : ''}Si es nueva, se añade como ${spoolName(proposal)} con lo que gastó ya descontado.`,
      buttons: [...mine.map((s) => `Es mi ${spoolName(s)} (${Math.round(s.remainingG)} g)`), 'Es una bobina nueva', 'No descontar'],
      defaultId: 0,
      cancelId: mine.length + 1,
      noLink: true
    })
    const pick = mine[answer.response]
    if (pick) steps.push((d) => ({ ...d, spools: teachSpool(d.spools, pick.id, u) }))
    else if (answer.response === mine.length) {
      const now = new Date().toISOString()
      const spool: Spool = { ...proposal, id: newId(), createdAt: now, updatedAt: now }
      steps.push((d) => ({ ...d, spools: [spool, ...d.spools] }))
    }
  }
  return (d) => steps.reduce((x, f) => f(x), d)
}

/**
 * Pasa impresiones de Bambu Cloud al historial y descuenta sus gramos de las bobinas
 * (por la ranura del AMS si Cloud la indica; si no, por tipo y color). factor < 1 = cancelada a medias.
 */
function importCloudTasks(data: AppData, tasks: CloudTask[], factor = 1): AppData {
  let spools = [...data.spools]
  const printLog = [...data.printLog]
  const imported = new Set(printLog.map((entry) => entry.cloudId).filter(Boolean))
  const now = new Date().toISOString()
  const defaultPrice = data.settings.defaultPricePerKg ?? 0
  for (const task of tasks) {
    if (imported.has(task.id)) continue
    const list: CloudTask['filaments'] = task.filaments?.length ? taskFilaments(task, spools) : [{ grams: task.grams }]
    const filaments: JobFilament[] = list.map((f, i) => ({
      id: i + 1,
      type: f.type,
      color: f.color,
      trayIndex: f.trayIndex,
      grams: Math.max(0, typeof f.grams === 'number' && f.grams > 0 ? f.grams : list.length === 1 ? task.grams : 0)
    }))
    // Un filamento que no está en el inventario no se descuenta de otra bobina.
    const known = filaments.filter((f) => f.trayIndex !== undefined || isKnownFilament(f, spools))
    const deductions = deductionsForJob(known, spools, factor)
    const cost = deductionsCost(deductions, spools, defaultPrice)
    const byId = new Map(deductions.map((d) => [d.spoolId, d.grams]))
    spools = spools.map((s) => (byId.has(s.id) ? { ...s, remainingG: Math.max(0, Math.round(s.remainingG - byId.get(s.id)!)), opened: true, updatedAt: now } : s))
    const details = filaments.filter((f) => f.type || f.color).map((f) => [f.type, f.color].filter(Boolean).join(' '))
    printLog.push({
      id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4),
      cloudId: task.id,
      date: task.date || now,
      taskName: task.title,
      grams: Math.round(filaments.reduce((a, f) => a + f.grams, 0) * factor),
      source: 'cloud',
      counted: true,
      deductions: deductions.length ? deductions : undefined,
      spoolId: deductions.length === 1 ? deductions[0].spoolId : undefined,
      costEUR: cost.costEUR,
      costApprox: cost.approx,
      detail: details.length ? details.join(', ') : undefined,
      device: task.device,
      imageUrl: task.imageUrl,
      note: factor < 1 ? `Cancelada al ${Math.round(factor * 100)} %` : undefined
    })
    imported.add(task.id)
  }
  printLog.sort((a, b) => +new Date(b.date) - +new Date(a.date))
  return { ...data, spools, printLog }
}

/** Aviso al empezar una impresión: alguna bobina no tiene gramos suficientes. */
function warnShort(name: string, result: CheckResult, source: string): void {
  const lines = result.rows.filter((r) => r.status === 'short').map((r) => {
    const s = r.spool!
    const alt = r.alternative ? `\n   Tienes otra: ${r.alternative.brand} ${r.alternative.colorName} con ${Math.round(r.alternative.remainingG)} g.` : ''
    return `• ${s.brand} ${s.material} · ${s.colorName}: necesita ${Math.round(r.filament.grams)} g y quedan ${r.haveG} g (faltan ${-r.afterG} g).${alt}`
  })
  notify('No llega el filamento', `«${name}»: ${lines.length === 1 ? lines[0].slice(2) : `${lines.length} bobinas no llegan`}`)
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('print:short', { name, result })
    void dialog.showMessageBox(mainWindow, {
      type: 'warning',
      title: 'No llega el filamento',
      message: `«${name}» puede quedarse sin filamento.`,
      detail: `${lines.join('\n')}\n\nDatos de ${source}. Puedes pausar la impresión y cambiar la bobina antes de que se acabe.`,
      buttons: ['Entendido'],
      noLink: true
    })
  }
}

/** Consulta Bambu Cloud al iniciar y pregunta qué hacer con las impresiones nuevas. */
async function syncCloudHistoryOnStartup(): Promise<void> {
  const data = loadData()
  const cloud = data.settings.cloud
  if (!cloud?.token) return
  try {
    const result = await cloudTasks(cloud.token, cloud.region)
    if (!result.ok || !result.tasks?.length) {
      if (!result.ok) console.warn('[cloud-history] No se pudo actualizar el historial:', result.error)
      return
    }
    const importedIds = new Set(data.printLog.map((entry) => entry.cloudId).filter(Boolean))
    const ignoredIds = new Set(data.settings.cloudHistoryIgnoredIds ?? [])
    const fresh = result.tasks.filter((task) => !importedIds.has(task.id) && !ignoredIds.has(task.id))
    if (!fresh.length) return

    if (data.settings.cloudHistoryAutoImport) {
      const apply = await askUnknownFilaments(fresh)
      persist(importCloudTasks(apply(loadData()), fresh))
      return
    }
    if (!mainWindow || mainWindow.isDestroyed()) return
    const preview = fresh.slice(0, 4).map((task) => `• ${task.title}`).join('\n')
    const more = fresh.length > 4 ? `\n…y ${fresh.length - 4} más` : ''
    const answer = await dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: fresh.length === 1 ? 'Nueva impresión detectada' : 'Nuevas impresiones detectadas',
      message: fresh.length === 1
        ? 'Bambu Cloud ha detectado una impresión nueva.'
        : `Bambu Cloud ha detectado ${fresh.length} impresiones nuevas.`,
      detail: `${preview}${more}\n\n¿Quieres agregarlas al historial y actualizar el consumo de tus bobinas?`,
      buttons: ['Agregar ahora', 'No agregar', 'Siempre automáticamente'],
      defaultId: 0,
      cancelId: 1,
      noLink: true
    })
    if (answer.response === 0) {
      const apply = await askUnknownFilaments(fresh)
      persist(importCloudTasks(apply(loadData()), fresh))
    } else if (answer.response === 1) {
      const now = loadData()
      const nextIgnored = [...(now.settings.cloudHistoryIgnoredIds ?? []), ...fresh.map((task) => task.id)]
      persist({ ...now, settings: { ...now.settings, cloudHistoryIgnoredIds: [...new Set(nextIgnored)].slice(-300) } })
    } else if (answer.response === 2) {
      const apply = await askUnknownFilaments(fresh)
      const now = apply(loadData())
      persist(importCloudTasks({ ...now, settings: { ...now.settings, cloudHistoryAutoImport: true } }, fresh))
    }
  } catch (error) {
    console.error('[cloud-history] Error al actualizar el historial:', error)
  }
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1000,
    minHeight: 680,
    show: false,
    backgroundColor: '#f4efe6',
    autoHideMenuBar: true,
    title: 'Nuum Lab · Gestión de Impresión',
    // In dev, point the taskbar/window icon at the generated PNG (packaged builds use the embedded exe icon)
    icon: app.isPackaged ? undefined : join(__dirname, '../../build/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      // La pestaña Pedidos muestra la página de pedidos de claude.ai en un <webview>.
      webviewTag: true
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())
  // Solo se permite un <webview>: claude.ai, sin acceso a Node ni a la API de la app.
  mainWindow.webContents.on('will-attach-webview', (e, prefs, params) => {
    delete prefs.preload
    prefs.nodeIntegration = false
    prefs.contextIsolation = true
    const cuentas = params.src.startsWith(ACCOUNT_WEB + '/')
    if (cuentas) params.partition = 'persist:nuumcuenta'
    if (!/^https:\/\/claude\.ai\//.test(params.src) && !cuentas) e.preventDefault()
  })
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// AMS durumunu renderer'a aktif olarak ilet (pencere yıkıldıysa gönderme — kapanışta crash olmasın)
const watchDeps = {
  load: () => loadData(),
  save: (d: AppData) => persist(d),
  cloudTasks: async (): Promise<CloudTask[] | null> => {
    const cloud = loadData().settings.cloud
    if (!cloud?.token) return null
    const r = await cloudTasks(cloud.token, cloud.region)
    return r.ok ? (r.tasks ?? []) : null
  },
  importCloud: (d: AppData, tasks: CloudTask[], factor: number) => importCloudTasks(d, tasks, factor),
  warnShort,
  notify
}

onAmsState((state) => {
  handlePrinterState(state, watchDeps)
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    const planned = state.print?.taskName ? plannedFor(state.print.taskName) : undefined
    mainWindow.webContents.send('ams:state', planned && state.print ? { ...state, print: { ...state.print, ...planned } } : state)
  }
})

function registerIpc(): void {
  ipcMain.handle('app:checkUpdates', () => checkForAppUpdates(true))
  ipcMain.handle('data:get', () => loadData())

  ipcMain.handle('data:save', (_e, data: AppData) => {
    const prev = loadData()
    saveData(data)
    notifyLowStock(prev, data)
    scheduleAccountSync()
    return true
  })

  ipcMain.handle('catalog:get', () => buildCatalog())
  ipcMain.handle('catalog:getStatus', () => getRemoteCatalogStatus())
  ipcMain.handle('catalog:sync', (_e, force = false) => syncRemoteCatalog(Boolean(force)))

  ipcMain.handle('studio:getProfiles', (_e, path?: string) => {
    return readStudioProfiles(path)
  })

  ipcMain.handle('studio:autoPath', () => findStudioPath())

  ipcMain.handle('studio:pickPath', async () => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Elige la carpeta de Bambu Studio',
      properties: ['openDirectory']
    })
    return res.canceled ? null : res.filePaths[0]
  })

  ipcMain.handle('printer:scan', () => discoverPrinters())
  ipcMain.handle('printer:connect', (_e, settings: PrinterSettings) => connectPrinter(settings))

  // Bambu Cloud üzerinden bağlan (herhangi bir ağdan; LAN gerekmez)
  ipcMain.handle('printer:connectCloud', async (_e, serial: string) => {
    const { cloud } = loadData().settings
    if (!cloud?.token) return { ok: false, error: 'Primero inicia sesión en Bambu Cloud' }
    if (!serial) return { ok: false, error: 'No has elegido impresora' }
    const uidRes = await cloudUid(cloud.token, cloud.region)
    if (!uidRes.ok || !uidRes.uid) return { ok: false, error: uidRes.error ?? 'No se pudo leer tu usuario de Bambu' }
    return connectCloud({ serial, uid: uidRes.uid, token: cloud.token, region: cloud.region })
  })

  // Bambu Cloud'a bağlı yazıcıları listele
  ipcMain.handle('printer:cloudDevices', () => {
    const { cloud } = loadData().settings
    if (!cloud?.token) return { ok: false, error: 'Primero inicia sesión en Bambu Cloud' }
    return cloudDevices(cloud.token, cloud.region)
  })
  ipcMain.handle('printer:disconnect', () => {
    disconnectPrinter()
    return true
  })
  ipcMain.handle('printer:state', () => getAmsState())
  ipcMain.handle('printer:refresh', () => {
    refreshPrinter()
    return true
  })

  ipcMain.handle('cloud:login', (_e, account: string, password: string, region: 'global' | 'china') =>
    cloudLogin(account, password, region)
  )
  ipcMain.handle('cloud:loginCode', (_e, account: string, code: string, region: 'global' | 'china') =>
    cloudLoginCode(account, code, region)
  )
  ipcMain.handle('cloud:tasks', (_e, token: string, region: 'global' | 'china') => cloudTasks(token, region))

  // MakerWorld (renk uyumlu proje bulucu) — stored cloud token kullanır
  ipcMain.handle('mw:search', (_e, opts: { q?: string; navKey?: string; offset?: number; limit?: number }) => {
    const { cloud } = loadData().settings
    if (!cloud?.token) return { ok: false, error: 'Primero inicia sesión en Bambu Cloud' }
    return mwSearch(cloud.token, opts)
  })
  ipcMain.handle('mw:colors', (_e, id: number) => {
    const { cloud } = loadData().settings
    if (!cloud?.token) return { ok: false, error: 'Primero inicia sesión en Bambu Cloud' }
    return mwColors(cloud.token, id)
  })
  ipcMain.handle('mw:searchBrowser', (_e, keyword: string, scrolls?: number) => mwSearchBrowser(keyword, scrolls))

  onExternalChange((data) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('data:changed', data)
  })
  ipcMain.handle('sync:status', () => getSyncStatus())
  ipcMain.handle('sync:disable', () => {
    setSyncFolder(null, loadData())
    return getSyncStatus()
  })
  ipcMain.handle('sync:choose', async () => {
    if (!mainWindow) return getSyncStatus()
    const suggestions = ['G:\\Mi unidad\\@NUUMLAB\\@INVENTARIO FILAMENTO', 'G:\\Mi unidad\\@NUUMLAB', 'G:\\My Drive\\@NUUMLAB', join(app.getPath('home'), 'Google Drive')]
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: 'Carpeta compartida para el inventario (Google Drive, OneDrive…)',
      defaultPath: suggestions.find((p) => existsSync(p)),
      properties: ['openDirectory', 'createDirectory']
    })
    if (picked.canceled || !picked.filePaths[0]) return getSyncStatus()
    const folder = picked.filePaths[0]
    const mine = loadData()
    let initial = mine
    let other: ReturnType<typeof readSharedFile> = null
    try { other = readSharedFile(sharedFileIn(folder)) } catch { other = null }
    if (other) {
      const when = new Date(other.mtime).toLocaleString('es-ES')
      const answer = await dialog.showMessageBox(mainWindow, {
        type: 'question',
        title: 'Ya hay un inventario en esa carpeta',
        message: 'Esa carpeta ya tiene un inventario de Nuum Lab.',
        detail: `En la carpeta: ${other.data.spools.length} bobinas y ${other.data.printLog.length} impresiones (guardado el ${when}).\nEn este PC: ${mine.spools.length} bobinas y ${mine.printLog.length} impresiones.\n\n«Combinar» junta los dos sin perder nada; si una bobina está en los dos, se queda la versión más reciente.`,
        buttons: ['Combinar los dos', 'Usar el de la carpeta', 'Usar el de este PC', 'Cancelar'],
        defaultId: 0,
        cancelId: 3,
        noLink: true
      })
      if (answer.response === 3) return getSyncStatus()
      if (answer.response === 0) initial = mergeData(null, mine, other.data)
      if (answer.response === 1) initial = { ...other.data, settings: { ...other.data.settings, studioPath: mine.settings.studioPath } }
    }
    setSyncFolder(folder, initial)
    mainWindow.webContents.send('data:changed', initial)
    return getSyncStatus()
  })

  // --- Exportar inventario, impresiones y gasto a Excel o PDF ---
  ipcMain.handle('export:data', async (_e, kind: 'xlsx' | 'pdf') => {
    if (!mainWindow) return { ok: false, canceled: true }
    const stamp = new Date().toISOString().slice(0, 10)
    const res = await dialog.showSaveDialog(mainWindow, {
      title: kind === 'xlsx' ? 'Exportar a Excel' : 'Exportar informe PDF',
      defaultPath: join(app.getPath('documents'), `Nuum Lab - Filamento ${stamp}.${kind}`),
      filters: [kind === 'xlsx' ? { name: 'Excel', extensions: ['xlsx'] } : { name: 'PDF', extensions: ['pdf'] }]
    })
    if (res.canceled || !res.filePath) return { ok: false, canceled: true }
    try {
      const tables = buildTables(loadData(), new Date(), loadSales().ventas)
      const buf = kind === 'xlsx' ? makeXlsx(tables) : await makePdf(makeReportHtml(tables, 'Nuum Lab · Control de filamento', new Date().toLocaleDateString('es-ES', { dateStyle: 'long' })))
      writeFileSync(res.filePath, buf)
      return { ok: true, file: res.filePath }
    } catch (e: any) {
      return { ok: false, error: String(e?.message ?? e) }
    }
  })

  ipcMain.handle('app:version', () => app.getVersion())

  // --- Etiquetas con QR para las bobinas ---
  ipcMain.handle('labels:print', async (_e, ids: string[]) => {
    if (!mainWindow) return { ok: false, canceled: true }
    const spools = loadData().spools.filter((s) => ids.includes(s.id))
    if (!spools.length) return { ok: false, error: 'No hay bobinas' }
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Guardar etiquetas',
      defaultPath: join(app.getPath('documents'), `Etiquetas bobinas ${new Date().toISOString().slice(0, 10)}.pdf`),
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    })
    if (res.canceled || !res.filePath) return { ok: false, canceled: true }
    try {
      writeFileSync(res.filePath, await makePdf(await makeLabelsHtml(spools), false))
      return { ok: true, file: res.filePath }
    } catch (e: any) {
      return { ok: false, error: String(e?.message ?? e) }
    }
  })

  // --- Comprobar una impresión antes de lanzarla (3MF / G-code) ---
  ipcMain.handle('job:pick', async () => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Elige el proyecto que vas a imprimir',
      filters: [{ name: 'Bambu Studio', extensions: ['3mf', 'gcode'] }],
      properties: ['openFile']
    })
    if (res.canceled || !res.filePaths[0]) return null
    try { return { ok: true, job: readPrintFile(res.filePaths[0]) } } catch (e: any) { return { ok: false, error: String(e?.message ?? e) } }
  })
  ipcMain.handle('calc:load', () => loadCalc())
  ipcMain.handle('orders:get', () => getOrders())
  ipcMain.handle('account:get', () => getAccount())
  ipcMain.handle('account:refresh', () => refreshAccount())
  ipcMain.handle('account:login', async () => {
    const s = await accountLogin(mainWindow)
    if (s.user) await syncAccountData(true)
    return getAccount()
  })
  ipcMain.handle('account:logout', () => accountLogout())
  ipcMain.handle('account:sync', async () => {
    await syncAccountData(false, true)
    return getAccount()
  })
  ipcMain.handle('calc:save', (_e, state: unknown) => { const ok = saveCalc(state); scheduleAccountSync(); return ok })
  ipcMain.handle('sales:load', () => loadSales())
  ipcMain.handle('sales:save', (_e, state: unknown) => { const ok = saveSales(state); scheduleAccountSync(); return ok })
  ipcMain.handle('calc:pvpc', () => fetchPvpc())

  ipcMain.handle('job:read', (_e, file: string) => {
    try { return { ok: true, job: readPrintFile(file) } } catch (e: any) { return { ok: false, error: String(e?.message ?? e) } }
  })
  ipcMain.handle('job:recent', () => recentStudioProjects(loadData().settings.studioPath))
  ipcMain.handle('job:remember', (_e, name: string, filaments: JobFilament[]) => {
    rememberCheckedJob(name, filaments)
    return true
  })

  // --- Copias de seguridad y conflictos ---
  ipcMain.handle('backup:openFolder', () => {
    const dir = backupFolder()
    mkdirSync(dir, { recursive: true })
    void shell.openPath(dir)
    return true
  })
  ipcMain.handle('backup:restore', async (_e, file: string) => {
    if (!mainWindow) return null
    let preview = ''
    try {
      const b = readBackup(file)
      preview = `La copia tiene ${b.spools.length} bobinas y ${b.printLog.length} impresiones.`
    } catch { return { ok: false, error: 'No se pudo leer la copia.' } }
    const answer = await dialog.showMessageBox(mainWindow, {
      type: 'question',
      title: 'Restaurar copia',
      message: '¿Volver el inventario a esta copia?',
      detail: `${preview}\nEl inventario actual se guarda antes como otra copia, así que puedes deshacerlo. El otro PC recibirá el cambio.`,
      buttons: ['Restaurar', 'Cancelar'],
      defaultId: 1,
      cancelId: 1,
      noLink: true
    })
    if (answer.response !== 0) return { ok: false }
    const restored = restoreBackup(file)
    mainWindow.webContents.send('data:changed', restored)
    return { ok: true }
  })
  ipcMain.handle('sync:clearConflicts', () => {
    clearConflicts()
    return getSyncStatus()
  })
  onConflicts((found) => {
    const spools = found.filter((c) => c.kind === 'spool')
    if (spools.length) {
      notify(
        'Dos PCs cambiaron lo mismo a la vez',
        `${spools.map((c) => `${c.label} (${c.detail})`).join('\n')}\nSe quedó la versión más reciente; la otra está guardada en las copias.`
      )
    }
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('sync:conflicts', found)
  })

  ipcMain.handle('app:openDataFolder', () => {
    shell.showItemInFolder(getDataFilePath())
    return true
  })
}

// --- Screenshot mode (npm run shots): captures each page to docs/screenshots ---
const delay = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const SHOT_PAGES: [string, string][] = [
  ['nav-inicio', 'home'],
  ['nav-pedidos', 'orders'],
  ['nav-calc', 'calculator'],
  ['nav-ventas', 'sales'],
  ['nav-panel', 'dashboard'],
  ['nav-envanter', 'inventory'],
  ['nav-katalog', 'catalog'],
  ['nav-gecmis', 'history'],
  ['nav-ayarlar', 'settings'],
  ['nav-usuarios', 'users']
]
const REMOVE_TOUR = `document.querySelector('[data-tour-overlay]')?.remove(); true`
const REDACT = `(function(){
  document.querySelectorAll('.__redact').forEach(e=>e.remove());
  document.querySelectorAll('[data-redact]').forEach(el=>{
    const r=el.getBoundingClientRect(); if(r.width<2) return;
    const d=document.createElement('div'); d.className='__redact';
    d.style.cssText='position:fixed;z-index:99999;background:#070809;border-radius:8px;top:'+r.top+'px;left:'+r.left+'px;width:'+r.width+'px;height:'+r.height+'px';
    document.body.appendChild(d);
  }); return true })()`

async function captureScreens(win: BrowserWindow): Promise<void> {
  const dir = join(__dirname, '../../docs/screenshots')
  mkdirSync(dir, { recursive: true })
  await win.webContents.executeJavaScript(REMOVE_TOUR).catch(() => {})
  await delay(500)
  for (const [navId, name] of SHOT_PAGES) {
    await win.webContents
      .executeJavaScript(`(function(){const b=document.querySelector('[data-tour="${navId}"]'); if(b) b.click(); return !!b})()`)
      .catch(() => {})
    await delay(900)
    await win.webContents.executeJavaScript(REMOVE_TOUR).catch(() => {})
    if (name === 'settings') {
      await win.webContents.executeJavaScript(REDACT).catch(() => {})
      await delay(250)
    }
    const img = await win.webContents.capturePage()
    writeFileSync(join(dir, `${name}.png`), img.toPNG())
    console.log('captured', name)
    if (name === 'calculator') {
      await win.webContents.executeJavaScript(`(function(){const h=[...document.querySelectorAll('h2')].find(e=>e.textContent.includes('descuento')); if(h) h.closest('section').scrollIntoView({block:'end'}); return !!h})()`).catch(() => {})
      await delay(400)
      writeFileSync(join(dir, 'calculator-descuentos.png'), (await win.webContents.capturePage()).toPNG())
    }
  }
  app.quit()
}

// ── Pestaña Pedidos: claude.ai dentro de la app ──────────────────────────────
const CLAUDE_PARTITION = 'persist:claude'
const CLAUDE_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(claude\.ai|anthropic\.com|claudeusercontent\.com|accounts\.google\.com|google\.com|gstatic\.com|apple\.com)(\/|$)/i

function setupClaudeWebview(): void {
  // Sin «Electron/…» en el user-agent: algunos inicios de sesión (Google) rechazan navegadores integrados.
  const ses = session.fromPartition(CLAUDE_PARTITION)
  ses.setUserAgent(ses.getUserAgent().replace(/\s?(Electron|nuumlab-app|Nuum Lab)\/[^\s]+/gi, ''))
  app.on('web-contents-created', (_e, contents) => {
    if (contents.getType() !== 'webview') return
    if (contents.session === ses) watchOrdersWebview(contents)
    contents.setWindowOpenHandler(({ url }) => {
      // Ventanas de inicio de sesión: se abren dentro de la app, con la misma sesión.
      if (CLAUDE_HOSTS.test(url)) {
        return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 720, autoHideMenuBar: true, webPreferences: { partition: CLAUDE_PARTITION } } }
      }
      if (/^https?:/i.test(url)) void shell.openExternal(url)
      return { action: 'deny' }
    })
  })
}

app.whenReady().then(() => {
  setupClaudeWebview()
  loadAccount()
  onOrders((o) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('orders:changed', o)
  })
  onAccountChange((s) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('account:changed', s) })
  // Comprueba la cuenta al abrir y sube los cambios cada 30 s.
  setTimeout(() => { void refreshAccount().then(() => syncAccountData(false)) }, 1500)
  setInterval(() => { void syncAccountData(false) }, 30_000)
  // Si el administrador manda la cuenta a la papelera, la app se cierra para ese usuario en pocos minutos.
  setInterval(() => { void refreshAccount() }, 5 * 60_000)
  registerIpc()
  const appMenu = Menu.buildFromTemplate([{ label: 'Ayuda', submenu: [{ label: 'Buscar actualizaciones…', click: () => { void checkForAppUpdates(true) } }, { type: 'separator' }, { label: 'Acerca de Nuum Lab', click: () => { if (mainWindow) void dialog.showMessageBox(mainWindow, { title: 'Nuum Lab', message: `Nuum Lab · Gestión de Impresión ${app.getVersion()}`, buttons: ['Aceptar'] }) } }] }])
  Menu.setApplicationMenu(appMenu)
  createWindow()

  // Cambios de la web móvil: al abrir y cada 15 s.
  setTimeout(applyMobileInbox, 2500)
  setInterval(applyMobileInbox, 15_000)

  // Actualiza el historial de Bambu Cloud en cada inicio, sin bloquear la apertura.
  setTimeout(() => { void syncCloudHistoryOnStartup() }, 1800)

  // Sincroniza el catálogo global en segundo plano; si no hay red se conserva la caché local.
  setTimeout(() => { void syncRemoteCatalog().then((status) => {
    // Avisa a la interfaz si al menos una fuente trajo datos nuevos (aunque la otra haya fallado).
    if (status.providers?.some((p) => p.state === 'updated') && mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('catalog:updated')
  }) }, 900)

  // Busca nuevas versiones automáticamente al iniciar, sin bloquear la apertura.
  setTimeout(() => { void checkForAppUpdates() }, 5000)

  if (process.env.SHOTS && mainWindow) {
    mainWindow.webContents.once('did-finish-load', async () => {
      await delay(1600)
      if (mainWindow) await captureScreens(mainWindow)
    })
  }

  // ayarlarda otomatik bağlan açıksa yazıcıya bağlan (LAN veya Cloud)
  const data = loadData()
  const pr = data.settings.printer
  if (pr.autoConnect) {
    if (pr.mode === 'cloud' && data.settings.cloud?.token && pr.serial) {
      cloudUid(data.settings.cloud.token, data.settings.cloud.region).then((u) => {
        if (u.ok && u.uid) connectCloud({ serial: pr.serial, uid: u.uid, token: data.settings.cloud!.token, region: data.settings.cloud!.region })
      })
    } else if (pr.ip) {
      connectPrinter(pr)
    }
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  disconnectPrinter()
  if (process.platform !== 'darwin') app.quit()
})
