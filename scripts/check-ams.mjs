// Pruebas del AMS sin impresora: mensajes a medias de la A1/P1, colores sin poner, bobinas elegidas a mano
// y que nunca se ofrezca una bobina nueva si la del inventario encaja.
//   npm run check:ams
import { build } from 'esbuild'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join, dirname } from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import assert from 'assert/strict'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const work = mkdtempSync(join(tmpdir(), 'nuum-ams-'))
async function load(entry) {
  const out = join(work, entry.replace(/[\\/]/g, '_') + '.mjs')
  await build({ entryPoints: [join(root, entry)], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'silent' })
  return import(pathToFileURL(out).href)
}
let passed = 0
const ok = (t) => { passed++; console.log('  ✓ ' + t) }

const { mergeAmsReport } = await load('src/shared/ams-report.ts')
const { syncAmsSpools, placeInSlot } = await load('src/shared/ams-sync.ts')
const { isKnownFilament, closestSpools } = await load('src/shared/filament-match.ts')
const { spoolForFilament } = await load('src/shared/print-job.ts')

const T0 = '2026-12-20T10:00:00.000Z'
const later = (min) => new Date(+new Date(T0) + min * 60_000).toISOString()
const spool = (id, o = {}) => ({ id, brand: 'Marca', material: o.type ?? 'PLA', type: 'PLA', colorName: id, colorHex: '#000000', netWeightG: 1000, remainingG: 600, opened: true, amsUnit: null, amsSlot: null, createdAt: T0, updatedAt: T0, ...o })
const at = (spools, slot) => spools.find((s) => s.amsSlot === slot)?.id
const full = { tray_exist_bits: 'f', ams: [{ id: '0', tray: [
  { id: '0', tray_type: 'PLA', tray_color: '101010FF', remain: -1 },
  { id: '1', tray_type: 'PLA', tray_color: 'DE1010FF', remain: -1 },
  { id: '2', tray_type: 'PETG', tray_color: 'FFFFFFFF', remain: -1 },
  { id: '3', tray_type: 'PLA', tray_color: '2050E0FF', remain: -1 }
] }] }
const inv = [spool('negro', { colorHex: '#111111' }), spool('rojo', { colorHex: '#E01010' }), spool('petg', { type: 'PETG', colorHex: '#FFFFFF' }), spool('azul', { colorHex: '#2255DD' })]

console.log('Mensajes de la impresora')
let trays = mergeAmsReport([], full)
let r = syncAmsSpools(inv, trays, true, T0)
assert.deepEqual([0, 1, 2, 3].map((n) => at(r.spools, n)), ['negro', 'rojo', 'petg', 'azul'])
ok('cada ranura encuentra su bobina del inventario')

trays = mergeAmsReport(trays, { ams: [{ id: '0', tray: [{ id: '3', remain: 40 }] }] })
r = syncAmsSpools(r.spools, trays, true, T0)
assert.deepEqual([0, 1, 2, 3].map((n) => at(r.spools, n)), ['negro', 'rojo', 'petg', 'azul'])
assert.equal(r.unknown.length, 0)
ok('un mensaje a medias (solo una ranura) no saca las demás bobinas del AMS')

assert.equal(mergeAmsReport(trays, { ams_status: 0 }), null)
ok('un mensaje sin ranuras no cambia nada')

const out1 = mergeAmsReport(trays, { tray_exist_bits: 'd', ams: [{ id: '0', tray: [{ id: '1' }] }] })
r = syncAmsSpools(r.spools, out1, true, T0)
assert.equal(at(r.spools, 1), undefined)
assert.equal(at(r.spools, 0), 'negro')
ok('al sacar una bobina, solo esa vuelve a la estantería')

console.log('Color sin poner')
const blank = mergeAmsReport([], { tray_exist_bits: '1', ams: [{ id: '0', tray: [{ id: '0', tray_type: '', tray_color: '00000000' }] }] })
assert.equal(blank[0].unset, true)
assert.equal(blank[0].colorHex, undefined)
assert.equal(syncAmsSpools(inv, blank, true, T0).unknown.length, 1)
ok('00000000 es «sin color», no negro: no se confunde con la bobina negra')
r = syncAmsSpools(inv.map((s) => (s.id === 'rojo' ? { ...s, amsUnit: 0, amsSlot: 0 } : s)), blank, true, T0)
assert.equal(at(r.spools, 0), 'rojo')
ok('si la impresora aún no sabe qué hay, se queda la bobina que estaba')

console.log('Bobina elegida a mano')
// Es marrón en el inventario, pero en la impresora está puesta como naranja: por el color solo no se reconoce.
const brown = [spool('marron', { type: 'PLA+', colorHex: '#5A3010' }), spool('gris', { colorHex: '#808080' })]
const orange = mergeAmsReport([], { tray_exist_bits: '2', ams: [{ id: '0', tray: [{ id: '0' }, { id: '1', tray_type: 'PLA', tray_color: 'FF8000FF', remain: -1 }] }] })
assert.equal(syncAmsSpools(brown, orange, true, T0).unknown.length, 1)
let s = placeInSlot(brown, 'marron', 0, 1, T0)
r = syncAmsSpools(s, orange, true, T0)
assert.equal(at(r.spools, 1), 'marron')
assert.equal(r.unknown.length, 0)
ok('la que pones a mano se queda aunque el color no se parezca')
const gone = mergeAmsReport(orange, { tray_exist_bits: '0' })
r = syncAmsSpools(r.spools, gone, true, later(60))
assert.equal(at(r.spools, 1), undefined)
r = syncAmsSpools(r.spools, orange, true, later(120))
assert.equal(at(r.spools, 1), 'marron')
assert.equal(r.unknown.length, 0)
ok('al volver a cargarla la reconoce sola')
assert.ok(isKnownFilament({ type: 'PLA', color: '#FF8000' }, r.spools))
assert.equal(spoolForFilament({ type: 'PLA', color: '#FF8000' }, r.spools)?.id, 'marron')
ok('y al descontar una impresión tampoco propone una nueva')
const again = syncAmsSpools(r.spools, orange, true, later(121))
assert.equal(again.changed, false)
ok('repetir el mismo estado no cambia nada')

s = placeInSlot(brown, 'gris', 0, 0, T0)
assert.equal(at(syncAmsSpools(s, orange, true, later(5)).spools, 0), 'gris')
assert.equal(at(syncAmsSpools(s, orange, true, later(45)).spools, 0), undefined)
ok('puesta en una ranura vacía, espera media hora a que la cargues')

console.log('Tipos y chips')
const plus = [spool('plus', { type: 'PLA+', colorHex: '#E01010' }), spool('cf', { type: 'PLA-CF', colorHex: '#DE1010' })]
assert.equal(at(syncAmsSpools(plus, mergeAmsReport([], full), true, T0).spools, 1), 'plus')
ok('PLA+ encaja con «PLA» de la impresora y PLA-CF no')
assert.ok(isKnownFilament({ type: 'PLA', color: '#DE1010' }, [spool('gastada', { colorHex: '#E01010', remainingG: 0 })]))
ok('una bobina a 0 g sigue siendo tu bobina')
const chip = mergeAmsReport([], { tray_exist_bits: '1', ams: [{ id: '0', tray: [{ id: '0', tray_type: 'PLA', tray_color: 'DE1010FF', tag_uid: 'AA11', tray_uuid: 'BB22', remain: 100 }] }] })
const wrong = [spool('mala', { colorHex: '#E01010', rfidUid: 'AA11', rfidSpool: 'BB22' }), spool('buena', { colorHex: '#C01020' })]
assert.equal(at(syncAmsSpools(wrong, chip, true, T0).spools, 0), 'mala')
r = syncAmsSpools(placeInSlot(wrong, 'buena', 0, 0, T0), chip, true, T0)
assert.equal(at(r.spools, 0), 'buena')
assert.equal(r.spools.find((x) => x.id === 'mala').rfidSpool, undefined)
assert.equal(r.spools.find((x) => x.id === 'buena').rfidSpool, 'BB22')
assert.equal(r.spools.find((x) => x.id === 'buena').remainingG, 600)
ok('corregir a mano pasa el chip a la bobina buena sin tocar sus gramos')
assert.equal(closestSpools({ type: 'PLA', color: '#DE1010' }, inv)[0].id, 'rojo')
ok('la primera sugerencia es la más parecida')

console.log(`\n${passed} pruebas correctas`)
