// Pruebas de Ventas sin abrir la app: ganancia real, resumen, plazos y unión de dos PCs.
//   npm run check:ventas
import { build } from 'esbuild'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join, dirname } from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import vm from 'vm'
import assert from 'assert/strict'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const work = mkdtempSync(join(tmpdir(), 'nuum-ventas-'))
async function load(entry) {
  const out = join(work, entry.replace(/[\\/]/g, '_') + '.mjs')
  await build({ entryPoints: [join(root, entry)], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'silent', external: ['electron'] })
  return import(pathToFileURL(out).href)
}
let passed = 0
const ok = (t) => { passed++; console.log('  ✓ ' + t) }
const v = await load('src/shared/ventas.ts')
const tables = await load('src/shared/export-tables.ts')

const T0 = '2026-12-10T10:00:00.000Z'
const spool = { id: 's1', brand: 'Marca', material: 'PLA', type: 'PLA', colorName: 'Rojo', colorHex: '#E01010', netWeightG: 1000, remainingG: 500, opened: true, priceEUR: 20, createdAt: T0, updatedAt: T0 }
const print = (id, g, taskName, date = T0) => ({ id, date, taskName, grams: g, source: 'cloud', counted: true, deductions: [{ spoolId: 's1', grams: g }] })
const data = { spools: [spool], printLog: [print('p1', 100, 'Llavero Max v2.3mf'), print('p2', 50, 'Jarron.3mf', '2026-12-12T10:00:00.000Z')], customCatalog: [], settings: { defaultPricePerKg: 20, lowStockThreshold: 150 } }
const venta = (id, o = {}) => ({ id, titulo: 'Llavero', fecha: '2026-12-10', cantidad: 1, cobrado: 20, iva: 0, comision: 0, gastos: 0, costeEstimado: 5, filamentoEstimado: 3, impresiones: [], pagado: false, creado: T0, updatedAt: T0, ...o })

let c = v.cuentaVenta(venta('a'), data)
assert.equal(c.ganancia, 15)
ok('sin impresiones usa el coste calculado')
c = v.cuentaVenta(venta('a', { impresiones: ['p1'] }), data)
assert.equal(c.filamento, 2)
assert.equal(c.coste, 4)
assert.equal(c.ganancia, 16)
ok('con impresiones, el filamento real sustituye al calculado (100 g a 20 €/kg = 2 €)')
c = v.cuentaVenta(venta('a', { cobrado: 24.2, iva: 4.2, comision: 2, gastos: 3 }), data)
assert.equal(c.ganancia, 10)
ok('IVA, comisión y envío no cuentan como ganancia')
assert.equal(v.cuentaVenta(venta('a', { impresiones: ['borrada'] }), data).real, false)
ok('si se borra la impresión, vuelve al calculado')

const r = v.resumenVentas([venta('a'), venta('b', { pagado: true, fecha: '2026-11-02', cobrado: 30 })], data, '2026-12')
assert.deepEqual([r.ventas, r.vendido, r.ganancia, r.porCobrar, r.sinCobrar], [1, 20, 15, 20, 1])
ok('resumen del mes y lo que falta por cobrar')
const now = new Date(2026, 11, 22, 23, 30)
assert.equal(v.diasHasta('2026-12-23', now), 1)
assert.equal(v.diasHasta('2026-12-20', now), -2)
assert.equal(v.diasHasta('', now), null)
assert.equal(v.textoPlazo(-2), 'hace 2 días')
ok('plazos contados por días del calendario')
assert.equal(v.impresionesParecidas('Llavero de Max', data.printLog, new Set())[0].entry.id, 'p1')
assert.equal(v.impresionesParecidas('Llavero de Max', data.printLog, new Set(['p1'])).length, 1)
ok('propone la impresión que se llama parecido y no repite las ya usadas')

const base = { ventas: [venta('a'), venta('b')] }
const mine = { ventas: [venta('a', { pagado: true, updatedAt: '2026-12-11T10:00:00.000Z' }), venta('b'), venta('c')] }
const theirs = { ventas: [venta('a', { notas: 'x', updatedAt: '2026-12-12T10:00:00.000Z' }), venta('d')] }
const m = v.mergeVentas(base, mine, theirs)
assert.deepEqual(m.ventas.map((x) => x.id).sort(), ['a', 'c', 'd'])
assert.equal(m.ventas.find((x) => x.id === 'a').notas, 'x')
ok('dos PCs: se suman las nuevas, se respeta lo borrado y gana el último cambio')
assert.deepEqual(v.mergeVentas(null, mine, null).ventas.length, 3)
assert.deepEqual(v.leerVentas({ pedidos: [] }).ventas, [])
ok('una cuenta sin ventas no borra las de este PC')

assert.equal(tables.buildTables(data, now).length, 4)
assert.deepEqual(tables.buildTables(data, now, [venta('a')])[4].rows[0].slice(4, 9), [20, 0, 5, 15, 'No'])
ok('hoja Ventas al exportar, solo si hay ventas')

// La lectura de Pedidos corre dentro de la página: la lista no es una variable global, sino que está en su localStorage.
const { READ } = await (async () => {
  const out = join(work, 'peek.mjs')
  await build({ entryPoints: [join(root, 'src/main/orders-peek.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'silent', plugins: [{ name: 'electron', setup(b) { b.onResolve({ filter: /^electron$/ }, () => ({ path: 'electron', namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const app = {}; export const webContents = {}; export const BrowserWindow = {}; export const ipcMain = {}' })) } }] })
  return import(pathToFileURL(out).href)
})()
const page = (win, store) => vm.runInNewContext(READ, { window: win, localStorage: { getItem: (k) => store[k] ?? null }, setTimeout, clearTimeout, JSON, Promise, Map })
const pedidos = [{ id: 'x1', titulo: 'Llavero', estado: 'pendiente', fecha: '2026-12-24', cantidad: 3 }]
assert.equal(JSON.parse(await page({}, { 'nuum-pedidos': JSON.stringify({ pedidos }) }))[0].fecha, '2026-12-24')
assert.equal(JSON.parse(await page({ nuumPedidos: () => pedidos }, {}))[0].cantidad, 3)
assert.equal(await page({}, {}), null)
ok('el resumen de pedidos se lee de la página de Pedidos')

console.log(`\n${passed} pruebas correctas`)
