import React, { useEffect, useMemo, useRef, useState } from 'react'
import { sugerirDescuentos, type TramoDescuento } from '../lib/calc'
import { Minus, Plus, FileUp, Save, Receipt, Trash2, Download, X, Zap, Eraser, HandCoins } from 'lucide-react'
import { useData } from '../state'
import { spoolForFilament } from '../../../shared/print-job'
import type { Spool } from '../../../shared/types'
import { mergeCalc } from '../../../shared/calc-merge'
import { apuntarVenta, deCalculo } from '../lib/ventas'
import { LOCKUP } from '../lib/lockup'
import {
  calcular, num, NUEVOS, BASE_PERFIL, BASE_FORM, parteBase,
  type Form, type Perfil, type Producto, type CalcState, type Parte, type Modo
} from '../lib/calc'

// Calculadora de precios: la misma de claude.ai («Nuum Lab · Precios»), ahora dentro de la app.
// Novedades: el precio del filamento sale de tus bobinas y un 3MF rellena horas y gramos.

const dinero = (v: number, cur = 'EUR'): string => new Intl.NumberFormat('es-ES', { style: 'currency', currency: cur }).format(v)
const precio3 = (v: number, cur = 'EUR'): string => new Intl.NumberFormat('es-ES', { style: 'currency', currency: cur, maximumFractionDigits: 3 }).format(v)
const nf = (v: number): string => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 }).format(v)
const duracion = (h: number): string => { const m = Math.round(h * 60); return Math.floor(m / 60) + ' h ' + (m % 60) + ' min' }
const coma = (v: number): string => String(Math.round(v * 100) / 100).replace('.', ',')
const LUZ_KEY = 'nuum-calc-luz'

function nuevoEstado(): CalcState {
  return { perfiles: [{ id: 'p1', ...BASE_PERFIL }], actual: 'p1', productos: [], form: { ...BASE_FORM } }
}
function valido(e: unknown): e is CalcState {
  const x = e as CalcState
  return !!x && Array.isArray(x.perfiles) && x.perfiles.length > 0 && Array.isArray(x.productos)
}

function Field({ label, value, onChange, wide, hint }: { label: React.ReactNode; value: string; onChange: (v: string) => void; wide?: boolean; hint?: string }): React.JSX.Element {
  return (
    <label className={wide ? 'col-span-2' : ''}>
      <span className="label">{label}</span>
      <input className="input" inputMode="decimal" value={value} placeholder={hint} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

export function Calculator(): React.JSX.Element {
  const { data } = useData()
  const [st, setSt] = useState<CalcState | null>(null)
  const [perfil, setPerfil] = useState<Perfil>({ id: 'p1', ...BASE_PERFIL })
  const [luz, setLuz] = useState<{ eurKwh: number; desde: string; hasta: string } | null>(() => {
    try { return JSON.parse(localStorage.getItem(LUZ_KEY) || 'null') } catch { return null }
  })
  const [msg, setMsg] = useState('')
  const [arrastrando, setArrastrando] = useState(false)
  const leerRef = useRef<(file?: File) => Promise<void>>(async () => {})
  useEffect(() => {
    // Un 3MF soltado en cualquier parte de la ventana mientras estás en la calculadora se lee aquí.
    const on = (e: Event): void => { const file = (e as CustomEvent<File>).detail; if (file) void leerRef.current(file) }
    window.addEventListener('nuum:calc-file', on)
    return () => window.removeEventListener('nuum:calc-file', on)
  }, [])
  const [recibo, setRecibo] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const saveTimer = useRef<number>()
  /** Lo que hay guardado en disco, y lo que falta por guardar. */
  const guardado = useRef<CalcState | null>(null)
  const pendiente = useRef<CalcState | null>(null)
  const stRef = useRef<CalcState | null>(null)
  stRef.current = st

  // Carga (archivo junto al inventario en Drive, o de este PC).
  useEffect(() => {
    void window.api.calcLoad().then((e) => {
      const s = valido(e) ? { ...nuevoEstado(), ...e, form: { ...BASE_FORM, ...NUEVOS, ...(e.form || {}) } } : nuevoEstado()
      if (!s.perfiles.some((p) => p.id === s.actual)) s.actual = s.perfiles[0].id
      guardado.current = s
      setSt(s)
      setPerfil({ ...BASE_PERFIL, ...NUEVOS, ...s.perfiles.find((p) => p.id === s.actual)! })
    })
    void window.api.calcPvpc().then((l) => { if (l) { setLuz(l); localStorage.setItem(LUZ_KEY, JSON.stringify(l)) } })
    // Productos o perfiles que llegan del otro PC: se suman a lo que tienes en pantalla sin tocar lo que escribes.
    const off = window.api.onCalcChanged(() => {
      void window.api.calcLoad().then((e) => {
        const mine = stRef.current
        if (!mine || !valido(e)) return
        const next = mergeCalc(guardado.current, mine, e) as CalcState
        guardado.current = e
        const p = next.perfiles.find((x) => x.id === next.actual)
        if (p) setPerfil({ ...BASE_PERFIL, ...NUEVOS, ...p })
        setSt(next)
        if (pendiente.current) persist(next)
      })
    })
    return () => {
      off()
      // Al salir de la pestaña se guarda ya lo último que escribiste.
      if (pendiente.current) { window.clearTimeout(saveTimer.current); void window.api.calcSave(pendiente.current); pendiente.current = null }
    }
  }, [])

  const persist = (s: CalcState, ok?: string): void => {
    window.clearTimeout(saveTimer.current)
    pendiente.current = s
    saveTimer.current = window.setTimeout(() => {
      pendiente.current = null
      guardado.current = s
      void window.api.calcSave(s).then((r) => { if (ok) setMsg(r ? ok + '.' : 'No se pudo guardar.') })
    }, ok ? 0 : 600)
  }
  const update = (patch: Partial<CalcState>, ok?: string): void => {
    setSt((prev) => { const n = { ...prev!, ...patch }; persist(n, ok); return n })
  }
  const setF = (k: keyof Form, v: unknown): void => { if (st) update({ form: { ...st.form, [k]: v } }) }
  // Los cambios del perfil se guardan solos (como borrador del perfil elegido).
  const setP = (k: keyof Perfil, v: string): void => {
    setPerfil((p) => {
      const n = { ...p, [k]: v }
      setSt((prev) => { const s = { ...prev!, perfiles: prev!.perfiles.map((x) => (x.id === prev!.actual ? { ...n, nombre: n.nombre.trim() || x.nombre } : x)) }; persist(s); return s })
      return n
    })
  }

  // Materiales del inventario con precio.
  const materiales = useMemo(() => {
    const out: { key: string; label: string; perKg: number }[] = []
    const tipos = new Map<string, { eur: number; g: number }>()
    for (const s of data.spools) {
      if (!s.priceEUR || !s.netWeightG) continue
      const t = tipos.get(s.type || '—') ?? { eur: 0, g: 0 }
      t.eur += s.priceEUR; t.g += s.netWeightG; tipos.set(s.type || '—', t)
      if (s.archived) continue
      out.push({ key: 'spool:' + s.id, label: `${s.brand} ${s.material} · ${s.colorName}${s.remainingG > 0 ? '' : ' (gastada)'}`, perKg: Math.round((s.priceEUR / s.netWeightG) * 100000) / 100 })
    }
    const medias = [...tipos].map(([t, a]) => ({ key: 'type:' + t, label: 'Media de ' + t, perKg: Math.round((a.eur / a.g) * 100000) / 100 }))
    return [...medias, ...out.sort((a, b) => a.label.localeCompare(b.label, 'es'))]
  }, [data.spools])

  if (!st) return <div className="text-sm text-gray-500">Cargando la calculadora…</div>
  const f = st.form
  const mix = f.material?.startsWith('mix:') ? [{ key: f.material, label: 'Colores del 3MF · ' + (f.mezcla || 'varias bobinas'), perKg: Number(f.material.slice(4)) || 0 }] : []
  const materialesTodos = [...mix, ...materiales]
  const mat = materialesTodos.find((m) => m.key === f.material)
  const cur = perfil.moneda || 'EUR'
  const usaAuto = perfil.luzModo === 'auto' && cur === 'EUR' && !!luz
  const kwh = usaAuto ? luz!.eurKwh : num(perfil.kwh)
  const pkg = mat ? mat.perKg : num(perfil.pkg)
  const ctx = { f, p: perfil, kwh, pkg }
  const q = Math.max(1, Math.round(num(f.cantidad)) || 1)
  const r = calcular(ctx, q)
  const pk = f.modo === 'pack'
  const uu = pk ? 'pack' : 'pieza'
  const soloTot = f.modo === 'partes' && f.gModo === 'todo'
  const D = (v: number): string => dinero(v, cur)

  const neto = r.subtotal
  const pm = neto ? (r.gan / neto) * 100 : 0
  const pc = r.costeT - r.envio > 0 ? (r.gan / (r.costeT - r.envio)) * 100 : 0
  const incompleta = r.pa ? r.sobra : r.inc
  const hasta = incompleta && !r.entera ? 'hasta ' : ''
  const avisos: string[] = []
  const bajo = r.gan < -0.004
  if (bajo) avisos.push('Ojo: este precio queda por debajo de tu coste.')
  if (r.conMinimo) avisos.push('Se ha aplicado tu pedido mínimo.')
  if (incompleta && r.pa) avisos.push('Alguna parte lleva varias copias por placa y la última placa va incompleta; su coste se calcula en proporción.')
  else if (incompleta) avisos.push(r.entera ? `Sobran ${r.sobraPz} piezas y su coste ya está incluido.` : 'La última placa va incompleta. El coste se calcula en proporción, como si imprimieras solo las que faltan.')
  const falta = [num(perfil.tarifa) ? '' : 'tu hora de trabajo', num(perfil.maquina) ? '' : 'el precio de la impresora'].filter(Boolean)

  let luzTxt = 'Luz: ' + precio3(kwh, cur) + '/kWh'
  if (usaAuto) luzTxt += ` · media PVPC con impuestos del ${luz!.desde.split('-').reverse().slice(0, 2).join('/')} al ${luz!.hasta.split('-').reverse().slice(0, 2).join('/')}`
  else if (perfil.luzModo === 'auto') luzTxt += cur !== 'EUR' ? ' · manual (el automático solo funciona en euros)' : ' · manual (aún no se ha podido leer el precio automático)'
  else luzTxt += ' · manual'

  // ── Perfiles ──
  const guardarPerfil = (): void => {
    const perfiles = st.perfiles.map((p) => (p.id === st.actual ? { ...perfil, nombre: perfil.nombre.trim() || p.nombre } : p))
    update({ perfiles }, 'Perfil guardado')
  }
  const nuevoPerfil = (): void => {
    let n = perfil.nombre.trim() || 'Perfil'
    if (st.perfiles.some((p) => p.nombre === n)) n += ' ' + (st.perfiles.length + 1)
    const nuevo = { ...perfil, id: 'p' + Date.now(), nombre: n }
    setPerfil(nuevo)
    update({ perfiles: [...st.perfiles, nuevo], actual: nuevo.id }, 'Perfil nuevo guardado')
  }
  const borrarPerfil = (): void => {
    if (st.perfiles.length < 2) { setMsg('Necesitas al menos un perfil.'); return }
    if (confirm !== 'perfil') { setConfirm('perfil'); setTimeout(() => setConfirm(null), 3000); return }
    const perfiles = st.perfiles.filter((p) => p.id !== st.actual)
    setPerfil({ ...BASE_PERFIL, ...NUEVOS, ...perfiles[0] })
    update({ perfiles, actual: perfiles[0].id }, 'Perfil borrado')
    setConfirm(null)
  }
  const elegirPerfil = (id: string): void => {
    const p = st.perfiles.find((x) => x.id === id)
    if (!p) return
    setPerfil({ ...BASE_PERFIL, ...NUEVOS, ...p })
    update({ actual: id })
  }

  // ── Productos ──
  const guardarProducto = (): void => {
    const nombre = f.nombre.trim()
    if (!nombre) { setMsg('Pon un nombre al producto para guardarlo.'); return }
    const prev = st.productos.find((p) => p.nombre.toLowerCase() === nombre.toLowerCase())
    const dato: Producto = { ...f, nombre, id: prev ? prev.id : 'x' + Date.now() }
    const productos = prev ? st.productos.map((p) => (p.id === prev.id ? dato : p)) : [...st.productos, dato]
    update({ productos }, prev ? 'Producto actualizado' : 'Producto guardado')
  }

  // ── 3MF: horas y gramos de Bambu Studio ──
  leerRef.current = (file?: File) => leer3mf(file)
  const limpiar = (): void => {
    if (!st) return
    update({ form: { ...st.form, nombre: '', cantidad: '1', horas: '', minutos: '', gramos: '', extra: '', trabajo: '', prep: '', fijo: '', envio: '', gTotal: '', material: '', mezcla: '', partes: [{ n: '', h: '', m: '', g: '', p: '1' }] } })
    setMsg('Calculadora limpia: rellena los datos de la nueva pieza.')
  }

  const leer3mf = async (file?: File): Promise<void> => {
    const res = file ? await window.api.readJobFile(file) : await window.api.pickJob()
    if (!res) return
    if (!res.ok || !res.job) { setMsg(res.error || 'No se pudo leer el archivo.'); return }
    const job = res.job
    const plates = job.plates.filter((p) => p.grams > 0)
    if (!plates.length) { setMsg('El archivo no trae gramos.'); return }
    const est = job.source === 'estimate' ? ' (aproximado: el 3MF no está laminado)' : ''
    const sinTiempo = plates.some((p) => !p.minutes)
    const nombre = f.nombre.trim() ? f.nombre : job.name.replace(/\.(3mf|gcode)$/i, '')
    // Filamento por color: cada color del 3MF se busca en tu inventario (tipo + color más parecido).
    const usados = new Map<string, { spool?: Spool; grams: number; color?: string; type?: string }>()
    for (const pl of plates) for (const fi of pl.filaments) {
      const sp = spoolForFilament(fi, data.spools)
      const k = sp ? sp.id : `${fi.type}|${fi.color}`
      const u = usados.get(k) ?? { spool: sp, grams: 0, color: fi.color, type: fi.type }
      u.grams += fi.grams
      usados.set(k, u)
    }
    const lista = [...usados.values()]
    const totalG = lista.reduce((a, u) => a + u.grams, 0)
    const precioPerfil = num(perfil.pkg) / 1000
    let material = f.material
    let mezcla = f.mezcla
    const conPrecio = (u: { spool?: Spool }): boolean => !!(u.spool?.priceEUR && u.spool.netWeightG)
    if (lista.length === 1 && lista[0].spool && conPrecio(lista[0])) material = 'spool:' + lista[0].spool.id
    else if (lista.length > 1 && totalG > 0 && lista.some(conPrecio)) {
      const eur = lista.reduce((a, u) => a + u.grams * (conPrecio(u) ? u.spool!.priceEUR! / u.spool!.netWeightG : precioPerfil), 0)
      material = 'mix:' + (Math.round((eur / totalG) * 1000 * 100) / 100)
      mezcla = lista.map((u) => `${u.spool ? `${u.spool.brand} ${u.spool.material} ${u.spool.colorName}` : `${u.type ?? '?'} ${u.color ?? ''} (sin bobina)`} ${Math.round(u.grams)} g`).join(' + ')
    }
    const colores = lista.map((u) => (u.spool ? `${u.spool.colorName} (${u.spool.brand})` : `${u.color ?? '?'} sin bobina en el inventario`)).join(', ')
    if (plates.length === 1) {
      const m = plates[0].minutes ?? 0
      update({ form: { ...f, nombre, material, mezcla, modo: f.modo === 'partes' ? 'pieza' : f.modo, horas: String(Math.floor(m / 60)), minutos: String(Math.round(m % 60)), gramos: coma(plates[0].grams) } })
    } else {
      const partes: Parte[] = plates.map((p, i) => ({ n: p.name || 'Placa ' + (i + 1), h: String(Math.floor((p.minutes ?? 0) / 60)), m: String(Math.round((p.minutes ?? 0) % 60)), g: coma(p.grams), p: '1' }))
      update({ form: { ...f, nombre, material, mezcla, modo: 'partes', gModo: 'partes', partes } })
    }
    const tiempoTxt = sinTiempo ? ' No trae el tiempo: ponlo a mano.' : job.source === 'estimate' ? ' El tiempo también es aproximado: lamina en Bambu Studio y guarda el proyecto para tener el real.' : ''
    setMsg(`Leído «${job.name}»: ${plates.length} ${plates.length === 1 ? 'placa' : 'placas'}${est}. Filamento: ${colores || 'sin datos de color'}.${tiempoTxt}`)
  }

  // ── Recibo ──
  const crearRecibo = async (): Promise<void> => {
    try { await document.fonts.ready } catch { /* sin fuentes extra */ }
    setRecibo(dibujarRecibo(f.nombre, q, r, cur).toDataURL('image/png'))
  }

  const partes = f.partes && f.partes.length ? f.partes : [parteBase()]
  const setParte = (i: number, k: keyof Parte, v: string): void => setF('partes', partes.map((p, j) => (j === i ? { ...p, [k]: v } : p)))
  const filas = [...new Set([1, 5, 10, 25, 50, 100, q])].sort((a, b) => a - b)

  return (
    <div
      className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.6fr)_minmax(340px,1fr)] gap-5 items-start pb-8"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { const file = e.dataTransfer.files[0]; if (file && /\.(3mf|gcode)$/i.test(file.name)) { e.preventDefault(); e.stopPropagation(); void leer3mf(file) } }}
    >
      <div className="space-y-5 min-w-0">
        {/* Perfil */}
        <section className="card p-5">
          <h2 className="font-semibold text-bambu mb-3">Perfil y gastos</h2>
          <div className="grid grid-cols-2 gap-3">
            <label><span className="label">Perfil</span>
              <select className="input" value={st.actual} onChange={(e) => elegirPerfil(e.target.value)}>
                {st.perfiles.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select></label>
            <label><span className="label">Precio de la luz</span>
              <select className="input" value={perfil.luzModo} onChange={(e) => { setP('luzModo', e.target.value); update({ perfiles: st.perfiles.map((p) => (p.id === st.actual ? { ...p, luzModo: e.target.value } : p)) }) }}>
                <option value="auto">Automático (internet)</option><option value="manual">Manual</option>
              </select></label>
          </div>
          <p className="mt-3 text-sm font-medium flex items-center gap-1.5"><Zap size={14} className="text-bambu" />{luzTxt}</p>
          <p className="text-xs text-gray-500 mt-1">Filamento {mat ? precio3(pkg, cur) + '/kg (de tu inventario)' : precio3(pkg, cur) + '/kg'} · extras +{nf(num(perfil.recargo))} % · comisión {nf(num(perfil.plataforma))} %{falta.length ? ' · Sin contar: ' + falta.join(' ni ') : ''}</p>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm text-gray-400">Editar precios y recargos</summary>
            <h3 className="text-xs font-semibold text-bambu mt-4 mb-2">Material y luz</h3>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Precio del filamento a mano (por kg)" value={perfil.pkg} onChange={(v) => setP('pkg', v)} />
              <Field label="Precio del kWh en manual" value={perfil.kwh} onChange={(v) => setP('kwh', v)} />
            </div>
            <h3 className="text-xs font-semibold text-bambu mt-4 mb-2">Impresora</h3>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Consumo medio (W)" value={perfil.vatios} onChange={(v) => setP('vatios', v)} />
              <Field label="Lo que te costó la impresora" value={perfil.maquina} onChange={(v) => setP('maquina', v)} />
              <Field label="Vida útil (horas)" value={perfil.vida} onChange={(v) => setP('vida', v)} />
              <Field label="Repuestos durante esa vida" value={perfil.repuestos} onChange={(v) => setP('repuestos', v)} />
              <Field label="Margen de fallos (%)" value={perfil.error} onChange={(v) => setP('error', v)} />
            </div>
            <h3 className="text-xs font-semibold text-bambu mt-4 mb-2">Tu trabajo y precios</h3>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tu hora de trabajo" value={perfil.tarifa} onChange={(v) => setP('tarifa', v)} />
              <Field label="Recargo sobre extras (%)" value={perfil.recargo} onChange={(v) => setP('recargo', v)} />
              <Field label="Pedido mínimo (sin envío ni IVA)" value={perfil.minimo} onChange={(v) => setP('minimo', v)} />
              <Field label="IVA a añadir (%) · 0 = no añadir" value={perfil.iva} onChange={(v) => setP('iva', v)} />
            </div>
            <h3 className="text-xs font-semibold text-bambu mt-4 mb-2">Plataforma de venta</h3>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Comisión (% de lo que paga el cliente)" value={perfil.plataforma} onChange={(v) => setP('plataforma', v)} />
              <Field label="Cargo fijo por venta" value={perfil.comisionFija} onChange={(v) => setP('comisionFija', v)} />
            </div>
            <h3 className="text-xs font-semibold text-bambu mt-4 mb-2">Perfil</h3>
            <div className="grid grid-cols-2 gap-3">
              <label><span className="label">Moneda</span>
                <select className="input" value={perfil.moneda} onChange={(e) => setP('moneda', e.target.value)}>
                  {[['EUR', 'Euros (EUR)'], ['USD', 'Dólares (USD)'], ['DOP', 'Pesos dominicanos (DOP)'], ['MXN', 'Pesos mexicanos (MXN)'], ['COP', 'Pesos colombianos (COP)'], ['ARS', 'Pesos argentinos (ARS)']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select></label>
              <label><span className="label">Nombre del perfil</span><input className="input" maxLength={40} value={perfil.nombre} onChange={(e) => setP('nombre', e.target.value)} /></label>
            </div>
            <div className="flex flex-wrap gap-2 mt-4">
              <button className="btn-primary" onClick={guardarPerfil}><Save size={15} /> Guardar perfil</button>
              <button className="btn-ghost" onClick={nuevoPerfil}>Guardar como nuevo</button>
              <button className="btn-danger" onClick={borrarPerfil}>{confirm === 'perfil' ? '¿Seguro?' : 'Borrar'}</button>
            </div>
          </details>
        </section>

        {/* Pedido */}
        <section className="card p-5">
          <h2 className="font-semibold text-bambu mb-3">Pedido</h2>
          <label><span className="label">Nombre del producto</span><input className="input" maxLength={60} placeholder="Ej.: llavero rueda" value={f.nombre} onChange={(e) => setF('nombre', e.target.value)} /></label>
          <span className="label mt-3">Cantidad de {uu}s a vender</span>
          <div className="flex gap-2 items-center">
            <button className="btn-ghost !px-3" aria-label="Quitar una" onClick={() => setF('cantidad', String(Math.max(1, q - 1)))}><Minus size={16} /></button>
            <input className="input !w-24 text-center !text-lg font-bold" inputMode="numeric" value={f.cantidad} onChange={(e) => setF('cantidad', e.target.value)} />
            <button className="btn-ghost !px-3" aria-label="Añadir una" onClick={() => setF('cantidad', String(q + 1))}><Plus size={16} /></button>
            <div className="flex gap-1.5 ml-2 flex-wrap">
              {[1, 5, 10, 25, 50].map((v) => <button key={v} className={`chip ${q === v ? '!bg-bambu !text-on-bambu' : ''}`} onClick={() => setF('cantidad', String(v))}>{v}</button>)}
            </div>
          </div>
        </section>

        {/* Impresión */}
        <section className="card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-bambu">Datos de impresión</h2>
            <div className="flex gap-2">
              <button className="btn-ghost !py-1.5" onClick={limpiar} title="Deja en blanco los datos de la pieza (el perfil no se toca)"><Eraser size={15} /> Limpiar calculadora</button>
            </div>
          </div>
          <div
            className={`mb-4 rounded-xl border-2 border-dashed px-4 py-4 text-center text-sm cursor-pointer transition-colors ${arrastrando ? 'border-bambu bg-bambu/10 text-bambu' : 'border-ink-600 text-gray-500 hover:border-bambu/60'}`}
            onClick={() => void leer3mf()}
            onDragEnter={(e) => { e.preventDefault(); setArrastrando(true) }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={() => setArrastrando(false)}
          >
            <FileUp size={18} className="inline mr-1.5 -mt-0.5" />
            {arrastrando ? 'Suelta el archivo para leerlo' : 'Arrastra aquí tu 3MF de Bambu Studio (o haz clic para buscarlo). Rellena horas, gramos y el filamento de cada color.'}
          </div>
          <div className="flex flex-wrap gap-2 mb-4">
            {([['pieza', 'Son de 1 pieza'], ['tanda', 'Son de una placa con varias'], ['pack', 'Pack de varias piezas'], ['partes', 'Va por partes (placas separadas)']] as [Modo, string][]).map(([m, l]) => (
              <button key={m} aria-pressed={f.modo === m} className={f.modo === m ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'} onClick={() => setF('modo', m)}>{l}</button>
            ))}
          </div>
          {f.modo === 'partes' && (
            <div className="mb-4 space-y-3">
              <label><span className="label">Filamento</span>
                <select className="input" value={f.gModo} onChange={(e) => setF('gModo', e.target.value)}>
                  <option value="partes">Gramos de cada parte</option><option value="total">Solo el total de todas las partes</option><option value="todo">Solo totales: placas, horas y gramos</option>
                </select></label>
              {soloTot && <Field label="Número de placas por pieza" value={f.nPl} onChange={(v) => setF('nPl', v)} />}
              {f.gModo === 'total' && <Field label="Gramos totales de una pieza (con purga)" value={f.gTotal} onChange={(v) => setF('gTotal', v)} />}
              {!soloTot && partes.map((p, i) => (
                <div key={i} className="rounded-xl border border-ink-600 p-3 bg-ink-900/40">
                  <div className="flex gap-2 items-end mb-2">
                    <label className="flex-1"><span className="label">Parte {i + 1}</span><input className="input" maxLength={40} placeholder="Ej.: base, tapa…" value={p.n} onChange={(e) => setParte(i, 'n', e.target.value)} /></label>
                    <button className="btn-ghost" disabled={partes.length < 2} aria-label={'Quitar la parte ' + (i + 1)} onClick={() => setF('partes', partes.filter((_, j) => j !== i))}><Trash2 size={15} /></button>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <Field label="Horas" value={p.h} onChange={(v) => setParte(i, 'h', v)} />
                    <Field label="Minutos" value={p.m} onChange={(v) => setParte(i, 'm', v)} />
                    {f.gModo !== 'total' && <Field label="Gramos" value={p.g} onChange={(v) => setParte(i, 'g', v)} />}
                    <Field label="Copias por placa" value={p.p} onChange={(v) => setParte(i, 'p', v)} />
                  </div>
                </div>
              ))}
              {!soloTot && <button className="btn-ghost" onClick={() => partes.length < 20 && setF('partes', [...partes, parteBase()])}><Plus size={15} /> Añadir parte</button>}
              {!soloTot && <p className="text-xs text-gray-500">{partes.length} {partes.length === 1 ? 'placa' : 'placas'} por pieza · {duracion(r.h)} · {nf(r.g)} g{f.gModo === 'total' ? ' (total que has puesto)' : ''}</p>}
            </div>
          )}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {pk && <Field label="Piezas por pack" value={f.nPack} onChange={(v) => setF('nPack', v)} />}
            {(f.modo === 'tanda' || pk) && <Field label="Piezas por placa" value={f.porTanda} onChange={(v) => setF('porTanda', v)} />}
            {(f.modo !== 'partes' || soloTot) && <>
              <Field label="Horas de impresión" value={f.horas} onChange={(v) => setF('horas', v)} />
              <Field label="Minutos" value={f.minutos} onChange={(v) => setF('minutos', v)} />
              <Field label="Gramos de filamento (con purga)" value={f.gramos} onChange={(v) => setF('gramos', v)} />
            </>}
            <Field label={`Extras por ${uu} (anilla, bolsa…)`} value={f.extra} onChange={(v) => setF('extra', v)} />
          </div>
          <p className="text-xs text-gray-500 mt-3">Arrastra aquí el 3MF laminado y se ponen solos el tiempo y los gramos de Bambu Studio.</p>
          {(f.modo === 'tanda' || pk) && (
            <label className="block mt-3"><span className="label">Si la última placa no se llena</span>
              <select className="input" value={f.placa} onChange={(e) => setF('placa', e.target.value)}>
                <option value="proporcional">Imprimo solo las piezas pedidas</option><option value="completa">Imprimo la placa entera (cobro las sobrantes)</option>
              </select></label>
          )}
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-gray-400">Tu tiempo, empaquetado y envío</summary>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <Field label={`Tu trabajo por ${uu} (minutos)`} value={f.trabajo} onChange={(v) => setF('trabajo', v)} />
              <Field label="Preparar el pedido o diseñar (minutos)" value={f.prep} onChange={(v) => setF('prep', v)} />
              <Field label="Empaquetado y otros, por pedido" value={f.fijo} onChange={(v) => setF('fijo', v)} />
              <Field label="Envío por pedido (se cobra a coste)" value={f.envio} onChange={(v) => setF('envio', v)} />
            </div>
            <p className="text-xs text-gray-500 mt-2">Tu hora de trabajo se pone en «Editar precios y recargos».</p>
          </details>
        </section>

        {/* Material */}
        <section className="card p-5">
          <h2 className="font-semibold text-bambu mb-3">Material</h2>
          <label><span className="label">Filamento usado</span>
            <select className="input" value={mat ? f.material : ''} onChange={(e) => setF('material', e.target.value)}>
              <option value="">Precio a mano del perfil · {precio3(num(perfil.pkg), cur)}/kg</option>
              {materialesTodos.map((m) => <option key={m.key} value={m.key}>{m.label} · {precio3(m.perKg, cur)}/kg</option>)}
            </select></label>
          <p className="text-xs text-gray-500 mt-2">
            {materiales.length ? 'El precio sale de lo que pagaste por tus bobinas. Si cambias el precio de una bobina en el inventario, aquí se actualiza solo.' : 'Pon el precio a tus bobinas en el inventario para elegirlas aquí.'}
          </p>
        </section>

        {/* Productos */}
        <section className="card p-5">
          <h2 className="font-semibold text-bambu mb-3">Productos guardados</h2>
          {!st.productos.length && <p className="text-sm text-gray-500">Aún no hay ninguno. Pon un nombre y pulsa «Guardar producto».</p>}
          {st.productos.map((pr) => (
            <div key={pr.id} className="flex items-center gap-2 py-2 border-b border-ink-700/50 last:border-0">
              <span className="flex-1 min-w-0 truncate">{pr.nombre}</span>
              <button className="btn-ghost !py-1.5" onClick={() => { const { id: _i, ...rest } = pr; update({ form: { ...BASE_FORM, ...NUEVOS, ...rest } }); setMsg('Cargado: ' + pr.nombre) }}>Cargar</button>
              <button className="btn-danger !py-1.5" onClick={() => {
                if (confirm !== pr.id) { setConfirm(pr.id); setTimeout(() => setConfirm(null), 3000); return }
                update({ productos: st.productos.filter((x) => x.id !== pr.id) }, 'Producto borrado'); setConfirm(null)
              }}>{confirm === pr.id ? '¿Seguro?' : 'Borrar'}</button>
            </div>
          ))}
        </section>
      {/* Descuento por cantidad */}
        <DescuentosSugeridos ctx={ctx} uu={uu} D={D} margen={f.margenMin ?? '40'} setMargen={(v) => setF('margenMin', v)}
          aplicar={(t) => {
            if (!st) return
            const elegidos = t.filter((x) => x.q > 1 && x.pct > 0).sort((a, b) => a.q - b.q)
            const tres = [5, 15, 25].map((q) => elegidos.find((x) => x.q === q)).filter(Boolean) as TramoDescuento[]
            const usar = (tres.length ? tres : elegidos.slice(0, 3))
            const form = { ...st.form }
            for (const i of [1, 2, 3] as const) {
              const x = usar[i - 1]
              form[`d${i}n`] = x ? String(x.q) : '0'
              form[`d${i}p`] = x ? String(x.pct) : '0'
            }
            update({ form })
            setMsg('Descuentos puestos en la sección Descuentos por cantidad.')
          }} />
      </div>

      <div className="space-y-5 min-w-0 xl:sticky xl:top-0">
        {/* Margen */}
        <section className="card p-5">
          <h2 className="font-semibold text-bambu mb-3">Margen de ganancia</h2>
          <div className="flex flex-wrap gap-1.5 mb-3">
            {['2', '2,5', '3', '3,5', '4', '5'].map((v) => <button key={v} className={`chip ${num(v) === num(f.mult) ? '!bg-bambu !text-on-bambu' : ''}`} onClick={() => setF('mult', v)}>×{v}</button>)}
          </div>
          <Field label="Multiplicador" value={f.mult} onChange={(v) => setF('mult', v)} />
          <p className="text-xs text-gray-500 mt-2">Con este precio ganas un {nf(pm)} % de lo que cobras (sin IVA ni envío), o un {nf(pc)} % encima de tu coste.</p>
          <label className="block mt-3"><span className="label">Redondear precio por {uu} hacia arriba</span>
            <select className="input" value={f.redondeo} onChange={(e) => setF('redondeo', e.target.value)}>
              <option value="0">Sin redondeo</option><option value="0.05">a 0,05</option><option value="0.1">a 0,10</option><option value="0.5">a 0,50</option><option value="1">a 1,00</option>
            </select></label>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm text-gray-400">Descuento por cantidad</summary>
            {([1, 2, 3] as const).map((i) => (
              <div key={i} className="grid grid-cols-2 gap-3 mt-2">
                <Field label={`Desde (${uu}s)`} value={f[`d${i}n`]} onChange={(v) => setF(`d${i}n`, v)} />
                <Field label="Descuento %" value={f[`d${i}p`]} onChange={(v) => setF(`d${i}p`, v)} />
              </div>
            ))}
            <p className="text-xs text-gray-500 mt-2">Con 0 % no se descuenta nada.</p>
          </details>
        </section>

        {/* Resultado */}
        <section className="card p-5" aria-live="polite">
          <h2 className="font-semibold text-bambu mb-3">Resultado</h2>
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-sm tabular-nums">
            {([
              [`Material por ${uu}`, r.mat, true], [`Luz por ${uu}`, r.luz, true], [`Repuestos por ${uu}`, r.des, true],
              [`Impresora por ${uu}`, r.maq, r.maq > 0], ['Margen de fallos', r.err, true], [`Extras por ${uu}`, r.ext, true],
              [`Tu trabajo por ${uu}`, r.tra, r.tra > 0], [`Gastos del pedido, por ${uu}`, r.fij, r.fij > 0]
            ] as [string, number, boolean][]).filter((x) => x[2]).map(([l, v]) => (
              <React.Fragment key={l}><dt className="text-gray-400">{l}</dt><dd className="text-right">{D(v)}</dd></React.Fragment>
            ))}
            <dt className="font-semibold">Tu coste por {uu}</dt><dd className="text-right font-semibold">{D(r.coste)}</dd>
            {pk && <><dt className="text-gray-400">Coste por pieza suelta</dt><dd className="text-right">{D(r.coste / r.nP)}</dd></>}
          </dl>
          <div className="mt-4 rounded-xl border-[3px] border-bambu p-3 text-bambu">
            <div className="text-[11px] font-bold tracking-wide">PRECIO POR {uu.toUpperCase()}{r.iva || r.envio ? ' (sin ' + [r.iva ? 'IVA' : '', r.envio ? 'envío' : ''].filter(Boolean).join(' ni ') + ')' : ''}</div>
            <div className="text-3xl font-extrabold tabular-nums">{D(r.unit)}</div>
            {pk && <div className="text-xs font-semibold mt-1">Sale a {D(r.unit / r.nP)} por pieza suelta ({r.nP} por pack)</div>}
          </div>
          <div className="mt-3 rounded-xl bg-bambu text-on-bambu p-3">
            <div className="text-[11px] font-bold tracking-wide">TOTAL A COBRAR ({q} {q === 1 ? uu : uu + 's'})</div>
            <div className="text-3xl font-extrabold tabular-nums">{D(r.total)}</div>
          </div>
          <div className="mt-3 rounded-xl bg-bambu/10 text-bambu p-3">
            <div className="text-[11px] font-bold tracking-wide">SI VENDES EN PLATAFORMA, COBRA</div>
            <div className="text-2xl font-extrabold tabular-nums">{D(r.plat)}</div>
            <div className="text-xs mt-1">La plataforma se queda {D(r.comis)} y a ti te llegan {D(r.plat - r.comis)}.</div>
          </div>
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-sm tabular-nums mt-4 pt-3 border-t border-ink-700/60">
            {r.envio > 0 && <><dt className="text-gray-400">Envío</dt><dd className="text-right">{D(r.envio)}</dd></>}
            {r.iva > 0 && <><dt className="text-gray-400">IVA</dt><dd className="text-right">{D(r.iva)}</dd></>}
            <dt className="text-gray-400">Coste del pedido</dt><dd className="text-right">{D(r.costeT)}</dd>
            <dt className="font-semibold">Ganancia del pedido</dt><dd className={`text-right font-semibold ${bajo ? 'text-accent-red' : ''}`}>{D(r.gan)}</dd>
            <dt className="text-gray-400">Margen de ganancia</dt><dd className="text-right">{nf(pm)} %</dd>
            {r.trabajoT > 0 && <><dt className="text-gray-400">Ganancia + tu trabajo</dt><dd className="text-right">{D(r.gan + r.trabajoT)}</dd></>}
            <dt className="text-gray-400">Ganancia por hora de impresión</dt><dd className="text-right">{r.h ? D(r.ganH) + '/h' : '—'}</dd>
            <dt className="text-gray-400">Descuento aplicado</dt><dd className="text-right">{r.desc ? nf(r.desc) + ' %' : 'Ninguno'}</dd>
            <dt className="text-gray-400">Placas a imprimir</dt><dd className="text-right">{r.placas}</dd>
            <dt className="text-gray-400">Tiempo de impresión</dt><dd className="text-right">{hasta + duracion(r.hTot)}</dd>
            <dt className="text-gray-400">Filamento</dt><dd className="text-right">{hasta + nf(r.gTot)} g</dd>
          </dl>
          {avisos.length > 0 && <p className={`text-xs mt-3 ${bajo ? 'text-accent-red' : 'text-gray-500'}`}>{avisos.join(' ')}</p>}
          <div className="flex flex-wrap gap-2 mt-4">
            <button className="btn-primary" onClick={guardarProducto}><Save size={15} /> Guardar producto</button>
            <button className="btn-ghost" onClick={() => void crearRecibo()}><Receipt size={15} /> Crear recibo</button>
            {cur === 'EUR' && <button className="btn-ghost" onClick={() => apuntarVenta({ titulo: f.nombre.trim(), ...deCalculo(r, q) })}><HandCoins size={15} /> Apuntar venta</button>}
          </div>
          {msg && <p className="text-xs text-gray-500 mt-2" role="status">{msg}</p>}
        </section>

        {/* Tabla */}
        <section className="card p-5">
          <h2 className="font-semibold text-bambu mb-3">Precios según cantidad</h2>
          <table className="w-full text-sm tabular-nums">
            <thead><tr className="text-gray-500 text-xs"><th className="text-left font-medium py-1.5">{pk ? 'Packs' : 'Piezas'}</th><th className="text-right font-medium">Por {uu}</th><th className="text-right font-medium">Total</th><th className="text-right font-medium">Ganancia</th></tr></thead>
            <tbody>
              {filas.map((c) => {
                const x = calcular(ctx, c)
                return (
                  <tr key={c} className={`border-t border-ink-700/50 ${c === q ? 'bg-bambu/10 font-semibold' : ''}`}>
                    <td className="py-1.5 pl-1">{c}</td><td className="text-right">{D(x.unit)}</td><td className="text-right">{D(x.total)}</td><td className="text-right pr-1">{D(x.gan)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
      </div>

      {recibo && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-6" role="dialog" aria-modal="true" aria-label="Recibo" onClick={(e) => { if (e.target === e.currentTarget) setRecibo(null) }}>
          <div className="max-w-sm w-full space-y-3">
            <img src={recibo} alt="Recibo" className="w-full rounded-xl" />
            <div className="flex gap-2">
              <a className="btn-primary flex-1" href={recibo} download={'Recibo Nuum Lab - ' + ((f.nombre.trim() || 'pedido').replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 40) || 'pedido') + '.png'}><Download size={15} /> Guardar imagen</a>
              <button className="btn-ghost flex-1 !bg-white/90" onClick={() => setRecibo(null)}><X size={15} /> Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function DescuentosSugeridos({ ctx, uu, D, margen, setMargen, aplicar }: {
  ctx: Parameters<typeof sugerirDescuentos>[0]
  uu: string
  D: (v: number) => string
  margen: string
  setMargen: (v: string) => void
  aplicar: (t: TramoDescuento[]) => void
}): React.JSX.Element {
  const m = num(margen)
  const tramos = useMemo(() => sugerirDescuentos(ctx, m), [ctx, m])
  const base = tramos[0]
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-3">
        <div>
          <h2 className="font-semibold text-bambu">¿Cuánto descuento puedo hacer?</h2>
          <p className="text-xs text-gray-500 mt-1 max-w-xl">
            Si te piden más {uu}s, aquí ves cuánto puedes rebajar cada una sin que la ganancia baje del mínimo que elijas.
            {base ? ` Una sola sale a ${D(base.unit)} y te cuesta ${D(base.coste)}.` : ''}
          </p>
        </div>
        <label className="text-xs text-gray-500 flex items-center gap-2">
          Ganancia mínima por {uu}
          <input className="input !w-20 text-right" inputMode="decimal" value={margen} onChange={(e) => setMargen(e.target.value)} />
          % del coste
        </label>
      </div>
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-gray-500 text-xs">
            <th className="text-left font-medium py-1.5">{uu === 'pack' ? 'Packs' : 'Piezas'}</th>
            <th className="text-right font-medium">Descuento</th>
            <th className="text-right font-medium">Máximo seguro</th>
            <th className="text-right font-medium">Precio por {uu}</th>
            <th className="text-right font-medium">Total</th>
            <th className="text-right font-medium">Ganas por {uu}</th>
            <th className="text-right font-medium">Ganas en total</th>
          </tr>
        </thead>
        <tbody>
          {tramos.map((t) => (
            <tr key={t.q} className="border-t border-ink-700/50">
              <td className="py-1.5 pl-1">{t.q}</td>
              <td className="text-right font-semibold">{t.q === 1 ? '—' : t.pct ? `${t.pct} %` : 'Ninguno'}</td>
              <td className="text-right text-gray-500">{t.q === 1 ? '—' : `${t.max} %`}</td>
              <td className="text-right">{D(t.unit)}</td>
              <td className="text-right">{D(t.total)}</td>
              <td className={`text-right ${t.ganUnit < 0 ? 'text-accent-red' : ''}`}>{D(t.ganUnit)}</td>
              <td className={`text-right pr-1 ${t.gan < 0 ? 'text-accent-red' : 'text-bambu'}`}>{D(t.gan)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex flex-wrap items-center gap-3 mt-4">
        <button className="btn-primary" disabled={!tramos.some((t) => t.pct > 0)} onClick={() => aplicar(tramos)}>Usar estos descuentos</button>
        <span className="text-xs text-gray-500">
          {tramos.some((t) => t.pct > 0)
            ? 'Propone 5 % desde 5, 10 % desde 10, 15 % desde 15, 20 % desde 25 y 25 % desde 50, sin pasar nunca del máximo seguro.'
            : 'Con este precio no hay margen para descuentos: sube el multiplicador o baja la ganancia mínima.'}
        </span>
      </div>
    </section>
  )
}

// ── Recibo en imagen (igual que en la calculadora web) ──
function aplicar(x: CanvasRenderingContext2D, t: string): void {
  for (const m of t.matchAll(/(translate|scale)\(([^)]+)\)/g)) {
    const n = m[2].trim().split(/[\s,]+/).map(Number)
    if (m[1] === 'translate') x.translate(n[0], n[1] ?? 0)
    else x.scale(n[0], n[1] ?? n[0])
  }
}
function dibujarRecibo(nombre: string, q: number, r: ReturnType<typeof calcular>, cur: string): HTMLCanvasElement {
  const D = (v: number): string => dinero(v, cur)
  const W = 1080, M = 80, VINO = '#4A1220', GRIS = '#75525a'
  const c = document.createElement('canvas'), x = c.getContext('2d')!
  const letra = (px: number, peso: number): void => { x.font = `${peso} ${px}px Inter, "Segoe UI", system-ui, sans-serif` }
  letra(40, 600)
  const lineas: string[] = []
  let l = ''
  for (const ch of Array.from(nombre.trim() || 'Pedido')) {
    if (l && x.measureText(l + ch).width > 560) { const i = l.lastIndexOf(' '); if (i > 0) { lineas.push(l.slice(0, i)); l = l.slice(i + 1) } else { lineas.push(l); l = '' } }
    l += ch
  }
  lineas.push(l)
  const extras: [string, number][] = []
  if (r.envio) extras.push(['Envío', r.envio])
  if (r.iva) extras.push(['IVA', r.iva])
  const H = 824 + lineas.length * 52 + extras.length * 64
  c.width = W; c.height = H
  x.fillStyle = '#fffbf4'; x.fillRect(0, 0, W, H)
  const k = 560 / 450
  for (const p of LOCKUP) {
    x.setTransform(k, 0, 0, k, (W - 560) / 2, 90)
    aplicar(x, p.t)
    x.fillStyle = VINO; x.fill(new Path2D(p.d))
  }
  x.setTransform(1, 0, 0, 1, 0, 0)
  const texto = (t: string, px: number, peso: number, color: string, X: number, Y: number, al: CanvasTextAlign = 'left'): void => { letra(px, peso); x.fillStyle = color; x.textAlign = al; x.fillText(t, X, Y, W - 2 * M) }
  const raya = (Y: number, g: number): void => { x.fillStyle = VINO; x.fillRect(M, Y, W - 2 * M, g) }
  texto('Recibo · ' + new Date().toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }), 30, 400, GRIS, W / 2, 290, 'center')
  let y = 360; raya(y, 3); y += 80
  texto(D(r.subtotal), 40, 600, VINO, W - M, y, 'right')
  lineas.forEach((t, i) => texto(t, 40, 600, '#2c0d14', M, y + i * 52))
  y += (lineas.length - 1) * 52 + 52
  texto(q + ' × ' + D(r.unit), 28, 400, GRIS, M, y)
  y += 20
  for (const [n, v] of extras) { y += 64; texto(n, 34, 400, '#2c0d14', M, y); texto(D(v), 34, 400, '#2c0d14', W - M, y, 'right') }
  y += 48; raya(y, 3); y += 40
  x.fillStyle = VINO; x.beginPath(); x.roundRect(M, y, W - 2 * M, 130, 22); x.fill()
  texto('Total', 38, 600, '#EFDDBF', M + 36, y + 80); texto(D(r.total), 58, 800, '#EFDDBF', W - M - 36, y + 86, 'right')
  texto('Entre dos, capa a capa. · Instagram @nuumlab', 28, 600, VINO, W / 2, H - 80, 'center')
  texto('Documento sin validez fiscal', 22, 400, GRIS, W / 2, H - 38, 'center')
  return c
}
