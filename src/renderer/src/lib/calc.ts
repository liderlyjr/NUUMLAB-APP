// Cálculo de precios: el mismo de la calculadora web «Nuum Lab · Precios», pasado a TypeScript.
// Los valores se guardan como texto (admiten coma decimal), igual que en la web.

export type Modo = 'pieza' | 'tanda' | 'pack' | 'partes'
export interface Parte { n: string; h: string; m: string; g: string; p: string }

export interface Perfil {
  id: string
  nombre: string
  luzModo: string
  moneda: string
  pkg: string
  kwh: string
  vatios: string
  vida: string
  repuestos: string
  error: string
  recargo: string
  plataforma: string
  maquina: string
  tarifa: string
  minimo: string
  iva: string
  comisionFija: string
}

export interface Form {
  nombre: string
  cantidad: string
  modo: Modo
  porTanda: string
  nPack: string
  horas: string
  minutos: string
  gramos: string
  extra: string
  mult: string
  redondeo: string
  d1n: string; d1p: string; d2n: string; d2p: string; d3n: string; d3p: string
  trabajo: string
  prep: string
  fijo: string
  envio: string
  placa: string
  partes: Parte[]
  gModo: string
  gTotal: string
  nPl: string
  /** '' = precio a mano del perfil · 'spool:<id>' · 'type:<PLA…>' */
  material: string
}

export type Producto = Form & { id: string }
export interface CalcState { perfiles: Perfil[]; actual: string; productos: Producto[]; form: Form }

export const BASE_PERFIL: Omit<Perfil, 'id'> = {
  nombre: 'Junior', luzModo: 'auto', moneda: 'EUR', pkg: '17', kwh: '0,27', vatios: '95', vida: '4331', repuestos: '140',
  error: '5', recargo: '30', plataforma: '15', maquina: '0', tarifa: '0', minimo: '0', iva: '0', comisionFija: '0'
}
export const parteBase = (): Parte => ({ n: '', h: '1', m: '0', g: '10', p: '1' })
export const NUEVOS = { nPack: '5', gModo: 'partes', gTotal: '0', nPl: '2', trabajo: '0', prep: '0', fijo: '0', envio: '0', placa: 'proporcional', material: '' }
export const BASE_FORM: Form = {
  nombre: '', cantidad: '1', modo: 'pieza', porTanda: '4', horas: '1', minutos: '10', gramos: '17', extra: '0,10', mult: '5', redondeo: '0',
  d1n: '10', d1p: '0', d2n: '25', d2p: '0', d3n: '50', d3p: '0', partes: [parteBase()], ...NUEVOS
}

export const num = (v: unknown): number => {
  const n = parseFloat(String(v ?? '').trim().replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : 0
}
const c2 = (v: number): number => Math.round(v * 100 + 1e-7) / 100
const arriba = (v: number): number => Math.ceil(v * 100 - 1e-7) / 100

export interface Ctx { f: Form; p: Perfil; kwh: number; pkg: number }

export function calcular({ f, p, kwh, pkg }: Ctx, q: number) {
  const modo = f.modo
  const gTotalModo = f.gModo === 'total'
  const soloTotales = modo === 'partes' && f.gModo === 'todo'
  const partes = f.partes && f.partes.length ? f.partes : [parteBase()]
  const pa = modo === 'partes'
  const pk = modo === 'pack', nP = pk ? Math.max(1, Math.round(num(f.nPack)) || 1) : 1
  const n = modo === 'tanda' || pk ? Math.max(1, Math.round(num(f.porTanda))) : 1
  const pp = pa ? partes.map((x) => ({ h: num(x.h) + num(x.m) / 60, g: num(x.g), k: Math.max(1, Math.round(num(x.p)) || 1) })) : []
  let h = pa ? pp.reduce((a, x) => a + x.h / x.k, 0) : num(f.horas) + num(f.minutos) / 60
  let g = pa ? (gTotalModo ? num(f.gTotal) : pp.reduce((a, x) => a + x.g / x.k, 0)) : num(f.gramos)
  let placas = pa ? pp.reduce((a, x) => a + Math.ceil(q / x.k), 0) : Math.ceil((q * nP) / n)
  const entera = (modo === 'tanda' || pk) && f.placa === 'completa'
  let veces = pa ? q : entera ? placas : (q * nP) / n
  let hTot = pa ? pp.reduce((a, x) => a + x.h * Math.ceil(q / x.k), 0) : h * placas
  let gTot = pa ? (gTotalModo ? g * q : pp.reduce((a, x) => a + x.g * Math.ceil(q / x.k), 0)) : g * placas
  let sobra = pa && pp.some((x) => q % x.k !== 0)
  if (soloTotales) {
    h = num(f.horas) + num(f.minutos) / 60; g = num(f.gramos); placas = Math.max(1, Math.round(num(f.nPl)) || 1) * q
    veces = q; hTot = h * q; gTot = g * q; sobra = false
  }
  const fr = veces / q
  const vida = num(p.vida)
  const mat = ((g * pkg) / 1000) * fr
  const luz = (num(p.vatios) / 1000) * h * kwh * fr
  const des = vida ? (num(p.repuestos) / vida) * h * fr : 0
  const maq = vida ? (num(p.maquina) / vida) * h * fr : 0
  const err = ((mat + luz + des + maq) * num(p.error)) / 100
  const base = mat + luz + des + maq + err, ext = num(f.extra)
  const tarifa = num(p.tarifa)
  const tra = (num(f.trabajo) / 60) * tarifa
  const fijos = (num(f.prep) / 60) * tarifa + num(f.fijo), fij = fijos / q
  const envio = num(f.envio)
  const coste = base + ext + tra + fij
  let desc = 0, desde = 0
  for (const i of [1, 2, 3] as const) {
    const a = num(f[`d${i}n`]), pc = num(f[`d${i}p`])
    if (a && pc && q >= a && a >= desde) { desde = a; desc = Math.min(pc, 100) }
  }
  let unit = (base * num(f.mult) + ext * (1 + num(p.recargo) / 100) + tra + fij) * (1 - desc / 100)
  const minimo = num(p.minimo)
  const conMinimo = c2(unit) * q < minimo - 0.001
  if (conMinimo) unit = arriba(minimo / q)
  const paso = num(f.redondeo)
  unit = paso ? Math.ceil(unit / paso - 1e-9) * paso : unit
  unit = c2(unit)
  const subtotal = c2(unit * q), neto = c2(subtotal + envio), iva = c2((neto * num(p.iva)) / 100), total = c2(neto + iva)
  const com = Math.min(num(p.plataforma), 95) / 100
  const plat = arriba((total + num(p.comisionFija)) / (1 - com))
  const costeT = coste * q + envio, gan = neto - costeT, horas = h * veces, trabajoT = tra * q + (num(f.prep) / 60) * tarifa
  const inc = !pa && (q * nP) % n !== 0, sobraPz = placas * n - q * nP
  return {
    inc, sobraPz, nP, hTot, gTot, sobra, pa, n, h, g, mat, luz, des, maq, err, ext, tra, fij, coste, costeT, desc, unit, subtotal,
    envio, iva, total, plat, comis: plat - total, gan, trabajoT, ganH: horas ? gan / horas : 0, placas, veces, entera, conMinimo
  }
}
