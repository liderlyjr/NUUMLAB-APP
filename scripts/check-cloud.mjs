// Prueba de la cuenta como almacén principal: dos PCs que sincronizan contra la "nube" (sin abrir la app).
//   npm run check:cloud
import { build } from 'esbuild'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join, dirname } from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import assert from 'assert/strict'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const work = mkdtempSync(join(tmpdir(), 'nuum-cloud-'))
const out = join(work, 'm.mjs')
await build({ stdin: { contents: "export * from './src/shared/sync-merge'; export * from './src/shared/calc-merge'", resolveDir: root, loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'silent' })
const { mergeData, sharedView, mergeCalc } = await import(pathToFileURL(out).href)

const now = (min) => new Date(Date.UTC(2026, 11, 15, 12, min)).toISOString()
const spool = (id, rem, min = 0) => ({ id, brand: 'Bambu Lab', material: 'PLA Basic', type: 'PLA', colorName: id, colorHex: '#000000', netWeightG: 1000, remainingG: rem, opened: true, createdAt: now(0), updatedAt: now(min) })
const inv = (spools, studioPath = '') => ({ spools, printLog: [], customCatalog: [], settings: { printer: { ip: '', serial: '', accessCode: '', autoConnect: false }, studioPath, lowStockThreshold: 150, amsAutoSync: true, rfidEnabled: true } })
let passed = 0
const ok = (t) => { passed++; console.log('  ✓ ' + t) }

// Misma lógica que syncAccountData en src/main/index.ts.
let cloud = null
function sync(pc) {
  let merged = pc.local
  if (cloud) merged = mergeData(pc.base ?? null, pc.local, cloud)
  pc.local = merged
  cloud = sharedView(merged)
  pc.base = cloud
}
const ids = (d) => d.spools.map((s) => s.id).sort().join(',')

console.log('Inventario')
const A = { local: inv([spool('rojo', 1000), spool('azul', 800)], 'C:/A') }
const B = { local: inv([spool('verde', 500)], 'D:/B') }
sync(A); assert.equal(ids(cloud), 'azul,rojo'); ok('El primer PC sube su inventario')
sync(B); assert.equal(ids(B.local), 'azul,rojo,verde'); assert.equal(B.local.settings.studioPath, 'D:/B'); ok('El segundo PC suma lo suyo sin perder nada y conserva sus ajustes locales')
sync(A); assert.equal(ids(A.local), 'azul,rojo,verde'); ok('El primero recibe la bobina del segundo')
A.local = { ...A.local, spools: A.local.spools.filter((s) => s.id !== 'azul') }
B.local = { ...B.local, spools: B.local.spools.map((s) => (s.id === 'rojo' ? spool('rojo', 600, 5) : s)) }
sync(A); sync(B); sync(A)
assert.equal(ids(A.local), 'rojo,verde'); assert.equal(ids(B.local), 'rojo,verde')
assert.equal(A.local.spools.find((s) => s.id === 'rojo').remainingG, 600)
ok('Borrado en un PC y gasto en otro a la vez: se aplican los dos')
assert.equal(A.local.settings.studioPath, 'C:/A'); assert.equal(cloud.settings.studioPath, undefined)
ok('Los ajustes de cada PC no se pisan')

console.log('Calculadora')
const perfil = { id: 'p1', nombre: 'Junior', kwh: '0,27' }
const calcA = { perfiles: [perfil], actual: 'p1', productos: [{ id: 'x1', nombre: 'Llavero' }], form: { nombre: 'A' } }
const calcB = { perfiles: [perfil], actual: 'p1', productos: [{ id: 'x2', nombre: 'Maceta' }], form: { nombre: 'B' } }
let c = mergeCalc(null, calcB, calcA)
assert.deepEqual(c.productos.map((p) => p.id).sort(), ['x1', 'x2']); assert.equal(c.form.nombre, 'B'); ok('Primera vez: se juntan los productos; el formulario es de cada PC')
const base = c
const aDel = { ...base, productos: base.productos.filter((p) => p.id !== 'x1') }
const bEdit = { ...base, productos: base.productos.map((p) => (p.id === 'x2' ? { ...p, nombre: 'Maceta XL' } : p)) }
c = mergeCalc(base, bEdit, aDel)
assert.deepEqual(c.productos.map((p) => p.nombre), ['Maceta XL']); ok('Producto borrado en un PC y otro editado en el otro: se aplican los dos')

console.log(`\n${passed} comprobaciones correctas`)
