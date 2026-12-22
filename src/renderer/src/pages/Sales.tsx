// Ventas: qué has vendido, cuánto te costó de verdad y cuánto te queda por cobrar.
import React, { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, ClipboardList, HandCoins, Pencil, Plus, Trash2, TrendingUp, Truck, Wallet } from 'lucide-react'
import { useData } from '../state'
import { useToast } from '../components/Toast'
import { Modal } from '../components/Modal'
import { BigStat, EmptyState } from '../components/ui'
import { euro } from '../components/PrintCheck'
import { num, type CalcState } from '../lib/calc'
import { cambiarVentas, deCalculo, precioProducto, type VentaNueva } from '../lib/ventas'
import type { OrderSummary } from '../../../shared/orders'
import { CANALES, cuentaVenta, diasHasta, hoyLocal, impresionesParecidas, resumenVentas, textoPlazo, type Venta } from '../../../shared/ventas'

const DESCARTADOS = 'nuum-pref-pedidos-sin-venta'
const dia = (f: string): string => { const d = new Date(f + 'T12:00:00'); return Number.isNaN(+d) ? f : d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) }
const mes = (m: string): string => { const t = new Date(m + '-15T12:00:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1) }
const txt = (n?: number): string => (n ? String(Math.round(n * 100) / 100).replace('.', ',') : '')

export function Sales({ draft, onDraftUsed, admin }: { draft: VentaNueva | null; onDraftUsed: () => void; admin: boolean }): React.JSX.Element {
  const { data } = useData()
  const { confirm } = useToast()
  const [ventas, setVentas] = useState<Venta[] | null>(null)
  const [orders, setOrders] = useState<OrderSummary | null>(null)
  const [periodo, setPeriodo] = useState(hoyLocal().slice(0, 7))
  const [soloDeben, setSoloDeben] = useState(false)
  const [form, setForm] = useState<{ inicial: VentaNueva; id?: string } | null>(null)
  const [error, setError] = useState('')
  const [descartados, setDescartados] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(DESCARTADOS) || '[]') as string[] } catch { return [] } })

  useEffect(() => {
    const load = (): void => void window.api.salesLoad().then((s) => setVentas(s.ventas))
    load()
    const off = window.api.onSalesChanged(load)
    void window.api.ordersGet().then(setOrders)
    const off2 = window.api.onOrders(setOrders)
    return () => { off(); off2() }
  }, [])
  useEffect(() => {
    if (!draft) return
    setForm({ inicial: draft })
    onDraftUsed()
  }, [draft, onDraftUsed])

  const aplicar = async (fn: (v: Venta[]) => Venta[]): Promise<boolean> => {
    const v = await cambiarVentas(fn)
    setError(v ? '' : 'No se pudo guardar. Prueba otra vez.')
    if (v) setVentas(v)
    return !!v
  }
  const poner = (id: string, patch: Partial<Venta>): void => {
    void aplicar((all) => all.map((v) => (v.id === id ? { ...v, ...patch, updatedAt: new Date().toISOString() } : v)))
  }
  const guardar = async (v: VentaNueva, id?: string): Promise<void> => {
    const now = new Date().toISOString()
    const ok = await aplicar((all) => id
      ? all.map((x) => (x.id === id ? { ...x, ...v, updatedAt: now } : x))
      : [{ titulo: 'Venta', fecha: hoyLocal(), cantidad: 1, cobrado: 0, iva: 0, comision: 0, gastos: 0, costeEstimado: 0, filamentoEstimado: 0, impresiones: [], pagado: false, ...v, id: crypto.randomUUID(), creado: now, updatedAt: now }, ...all])
    if (!ok) return
    setForm(null)
    // Que se vea lo que acabas de apuntar, aunque sea de otro mes.
    if (v.fecha && periodo && !v.fecha.startsWith(periodo)) setPeriodo(v.fecha.slice(0, 7))
  }
  const borrar = (v: Venta): void => {
    void confirm(`¿Borrar la venta «${v.titulo}»? No se puede deshacer.`, { danger: true }).then((ok) => { if (ok) void aplicar((all) => all.filter((x) => x.id !== v.id)) })
  }

  const lista = ventas ?? []
  const meses = [...new Set([hoyLocal().slice(0, 7), ...lista.map((v) => v.fecha.slice(0, 7))])].sort().reverse()
  const anios = [...new Set(meses.map((m) => m.slice(0, 4)))]
  const r = useMemo(() => resumenVentas(lista, data, periodo), [lista, data, periodo])
  const visibles = lista
    .filter((v) => (soloDeben ? !v.pagado : v.fecha.startsWith(periodo)))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado.localeCompare(a.creado))

  // Pedidos terminados que todavía no son una venta.
  const usados = new Set([...lista.map((v) => v.pedidoId), ...descartados])
  const porApuntar = admin && ventas ? (orders?.pedidos ?? []).filter((p) => p.estado === 'hecho' && !usados.has(p.id)).sort((a, b) => (b.cambio ?? 0) - (a.cambio ?? 0)) : []
  const descartar = (id: string): void => {
    const next = [...descartados, id].slice(-500)
    setDescartados(next)
    try { localStorage.setItem(DESCARTADOS, JSON.stringify(next)) } catch { /* sin almacenamiento */ }
  }

  if (!ventas) return <div className="text-sm text-gray-500">Cargando las ventas…</div>

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <select className="input w-auto" aria-label="Periodo" value={periodo} onChange={(e) => { setPeriodo(e.target.value); setSoloDeben(false) }}>
          {meses.map((m) => <option key={m} value={m}>{mes(m)}</option>)}
          {anios.map((a) => <option key={a} value={a}>Todo {a}</option>)}
          <option value="">Desde el principio</option>
        </select>
        <button className="btn-primary" onClick={() => setForm({ inicial: {} })}><Plus size={16} /> Apuntar venta</button>
      </div>
      {error && <p className="text-sm text-accent-red" role="alert">{error}</p>}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <BigStat icon={TrendingUp} label="Ganancia" value={euro(r.ganancia)} sub={r.vendido > 0 ? `${r.ventas} ${r.ventas === 1 ? 'venta' : 'ventas'}` : 'Aún no hay ventas'} tone={r.ganancia < 0 ? 'warn' : undefined} />
        <BigStat icon={HandCoins} label="Vendido" value={euro(r.vendido)} sub="Lo que pagan tus clientes" />
        <BigStat icon={Wallet} label="Lo que te costó" value={euro(r.coste)} sub="Filamento, luz, envíos y comisiones" />
        <button className="text-left h-full" aria-pressed={soloDeben} onClick={() => setSoloDeben(!soloDeben)}>
          <BigStat icon={AlertTriangle} label="Por cobrar" value={euro(r.porCobrar)} sub={r.sinCobrar ? `${r.sinCobrar} sin pagar · ${soloDeben ? 'ver todas' : 'ver cuáles'}` : 'Todo cobrado'} tone={r.sinCobrar ? 'warn' : undefined} />
        </button>
      </div>

      {porApuntar.length > 0 && (
        <section className="card p-5">
          <h2 className="font-semibold flex items-center gap-2 mb-1"><ClipboardList size={17} className="text-bambu" /> Pedidos hechos sin apuntar</h2>
          <p className="text-xs text-gray-500 mb-2">Ponles precio para saber cuánto ganaste, o quítalos si no eran para vender.</p>
          <ul className="divide-y divide-ink-700/50 max-h-60 overflow-y-auto">
            {porApuntar.map((p) => (
              <li key={p.id} className="py-2 flex items-center gap-3 text-sm">
                <span className="flex-1 min-w-0 truncate">{p.titulo || 'Sin título'}{p.cliente ? <span className="text-gray-500"> · {p.cliente}</span> : null}</span>
                <button className="btn-ghost py-1 px-2.5 text-xs" onClick={() => descartar(p.id)}>No era venta</button>
                <button className="btn-primary py-1 px-2.5 text-xs" onClick={() => setForm({ inicial: { pedidoId: p.id, titulo: p.titulo, cliente: p.cliente, cantidad: p.cantidad || 1, entrega: diasHasta(p.fecha) !== null ? p.fecha : undefined, fecha: hoyLocal(p.cambio ? new Date(p.cambio) : new Date()) } })}>Apuntar</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {visibles.length === 0 ? (
        <div className="card">
          <EmptyState icon={HandCoins} title={soloDeben ? 'No te debe nadie' : lista.length ? 'Sin ventas en este periodo' : 'Apunta tu primera venta'}
            text={lista.length ? undefined : 'Desde la calculadora, con «Apuntar venta», se rellenan solos el precio y el coste.'} />
        </div>
      ) : (
        <div className="card divide-y divide-ink-700/50">
          {visibles.map((v) => {
            const c = cuentaVenta(v, data)
            const d = v.entrega && !v.entregado ? diasHasta(v.entrega) : null
            return (
              <div key={v.id} className="flex items-center gap-4 px-4 py-3">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{v.titulo}{v.cantidad > 1 ? <span className="text-gray-500 font-normal"> × {v.cantidad}</span> : null}</div>
                  <div className="text-xs text-gray-500 truncate">
                    {[dia(v.fecha), v.cliente, v.canal, c.sinCoste ? 'sin coste apuntado' : c.real ? 'filamento real' : 'coste calculado'].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {d !== null && (
                  <button className={`chip shrink-0 ${d <= 1 ? 'text-accent-coral' : ''}`} title="Marcar como entregado" onClick={() => poner(v.id, { entregado: true })}>
                    <Truck size={13} /> {d < 0 ? `Atrasado, era ${textoPlazo(d)}` : `Entregar ${textoPlazo(d)}`}
                  </button>
                )}
                <button aria-pressed={v.pagado} title={v.pagado ? 'Marcar como sin pagar' : 'Marcar como pagado'}
                  className={`chip shrink-0 ${v.pagado ? 'text-bambu' : 'text-accent-coral'}`} onClick={() => poner(v.id, { pagado: !v.pagado })}>
                  {v.pagado ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />} {v.pagado ? 'Pagado' : 'Sin pagar'}
                </button>
                <div className="text-right shrink-0 w-32 tabular-nums">
                  <div className="text-sm font-semibold">{euro(v.cobrado)}</div>
                  <div className={`text-xs ${c.ganancia < 0 ? 'text-accent-red' : 'text-gray-500'}`}>{c.ganancia < 0 ? `pierdes ${euro(-c.ganancia)}` : `ganas ${euro(c.ganancia)}`}</div>
                </div>
                <button className="text-gray-600 hover:text-gray-200" title="Editar" aria-label={`Editar ${v.titulo}`} onClick={() => setForm({ inicial: v, id: v.id })}><Pencil size={15} /></button>
                <button className="text-gray-600 hover:text-accent-red" title="Borrar" aria-label={`Borrar ${v.titulo}`} onClick={() => borrar(v)}><Trash2 size={15} /></button>
              </div>
            )
          })}
        </div>
      )}

      {form && <VentaModal key={form.id ?? 'nueva'} inicial={form.inicial} id={form.id} ventas={lista} onClose={() => setForm(null)} onSave={(v) => void guardar(v, form.id)} />}
    </div>
  )
}

function Campo({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }): React.JSX.Element {
  return <label className={wide ? 'col-span-2' : ''}><span className="label">{label}</span>{children}</label>
}

function VentaModal({ inicial, id, ventas, onClose, onSave }: { inicial: VentaNueva; id?: string; ventas: Venta[]; onClose: () => void; onSave: (v: VentaNueva) => void }): React.JSX.Element {
  const { data } = useData()
  const [calc, setCalc] = useState<CalcState | null>(null)
  useEffect(() => { void window.api.calcLoad().then((s) => setCalc((s as CalcState) ?? null)) }, [])
  const [f, setF] = useState({
    titulo: inicial.titulo ?? '', cliente: inicial.cliente ?? '', fecha: inicial.fecha ?? hoyLocal(), entrega: inicial.entrega ?? '',
    cantidad: String(inicial.cantidad ?? 1), cobrado: txt(inicial.cobrado), iva: txt(inicial.iva), comision: txt(inicial.comision), gastos: txt(inicial.gastos),
    coste: txt(inicial.costeEstimado), canal: inicial.canal ?? '', notas: inicial.notas ?? '', pagado: inicial.pagado ?? false
  })
  const [filamento, setFilamento] = useState(inicial.filamentoEstimado ?? 0)
  const [impresiones, setImpresiones] = useState<string[]>(inicial.impresiones ?? [])
  const [prod, setProd] = useState('')
  const [todas, setTodas] = useState(false)
  const set = (patch: Partial<typeof f>): void => setF((p) => ({ ...p, ...patch }))
  const cantidad = Math.max(1, Math.round(num(f.cantidad)) || 1)

  const venta: VentaNueva = {
    pedidoId: inicial.pedidoId,
    titulo: f.titulo.trim(), cliente: f.cliente.trim() || undefined, fecha: f.fecha, entrega: f.entrega || undefined,
    entregado: f.entrega === (inicial.entrega ?? '') ? inicial.entregado : undefined,
    cantidad, cobrado: num(f.cobrado), iva: num(f.iva), comision: num(f.comision), gastos: num(f.gastos),
    costeEstimado: num(f.coste), filamentoEstimado: Math.min(filamento, num(f.coste)), impresiones, pagado: f.pagado,
    canal: f.canal || undefined, notas: f.notas.trim() || undefined
  }
  const c = cuentaVenta(venta as Venta, data)

  const usarProducto = (pid: string, q: number): void => {
    setProd(pid)
    const p = calc?.productos.find((x) => x.id === pid)
    const x = p && calc ? precioProducto(p, calc, data.spools, q) : null
    if (!p || !x) return
    const d = deCalculo(x.r, q)
    setFilamento(d.filamentoEstimado ?? 0)
    set({ titulo: f.titulo.trim() || p.nombre, cobrado: txt(d.cobrado), iva: txt(d.iva), gastos: txt(d.gastos), coste: txt(d.costeEstimado) })
  }

  const ocupadas = useMemo(() => new Set(ventas.filter((v) => v.id !== id).flatMap((v) => v.impresiones)), [ventas, id])
  const opciones = useMemo(() => impresionesParecidas(f.titulo, data.printLog, ocupadas), [f.titulo, data.printLog, ocupadas])
  const visibles = opciones.filter((o, i) => todas || i < 6 || impresiones.includes(o.entry.id))
  const euros = (calc?.perfiles.find((p) => p.id === calc.actual)?.moneda ?? 'EUR') === 'EUR'

  return (
    <Modal open wide onClose={onClose} title={id ? 'Editar venta' : 'Apuntar venta'}
      footer={<>
        <span className={`mr-auto self-center text-sm tabular-nums ${c.ganancia < 0 ? 'text-accent-red' : ''}`}>
          {num(f.cobrado) ? <>{c.ganancia < 0 ? 'Pierdes ' : 'Ganas '}<b>{euro(Math.abs(c.ganancia))}</b>{c.sinCoste ? ' (sin contar el coste)' : ` · te costó ${euro(c.coste)}`}</> : ''}
        </span>
        <button className="btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn-primary" disabled={!f.titulo.trim() || !f.fecha || !num(f.cobrado)} onClick={() => onSave(venta)}>Guardar</button>
      </>}>
      <div className="grid grid-cols-2 gap-4">
        {!!calc?.productos?.length && euros && (
          <Campo label="Rellenar con un producto de la calculadora" wide>
            <select className="input" value={prod} onChange={(e) => usarProducto(e.target.value, cantidad)}>
              <option value="">Elegir producto…</option>
              {calc.productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </Campo>
        )}
        <Campo label="Qué has vendido"><input className="input" autoFocus maxLength={80} value={f.titulo} onChange={(e) => set({ titulo: e.target.value })} /></Campo>
        <Campo label="Cliente"><input className="input" maxLength={60} value={f.cliente} onChange={(e) => set({ cliente: e.target.value })} /></Campo>
        <Campo label="Cantidad"><input className="input" inputMode="numeric" value={f.cantidad} onChange={(e) => { set({ cantidad: e.target.value }); if (prod) usarProducto(prod, Math.max(1, Math.round(num(e.target.value)) || 1)) }} /></Campo>
        <Campo label="Total que paga el cliente (€)"><input className="input" inputMode="decimal" value={f.cobrado} onChange={(e) => set({ cobrado: e.target.value })} /></Campo>
        <Campo label="Coste de hacerlo (€)"><input className="input" inputMode="decimal" value={f.coste} placeholder="Filamento, luz, extras" onChange={(e) => set({ coste: e.target.value })} /></Campo>
        <Campo label="Vendido por">
          <select className="input" value={f.canal} onChange={(e) => set({ canal: e.target.value })}>
            <option value="">Sin indicar</option>{CANALES.map((x) => <option key={x}>{x}</option>)}
          </select>
        </Campo>
        <Campo label="Fecha de la venta"><input type="date" className="input" value={f.fecha} onChange={(e) => set({ fecha: e.target.value })} /></Campo>
        <Campo label="Entregar antes de (opcional)"><input type="date" className="input" value={f.entrega} onChange={(e) => set({ entrega: e.target.value })} /></Campo>
        <label className="col-span-2 flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" className="accent-bambu w-4 h-4" checked={f.pagado} onChange={(e) => set({ pagado: e.target.checked })} /> Ya me ha pagado
        </label>
        <details className="col-span-2" open={!!(num(f.iva) || num(f.comision) || num(f.gastos) || f.notas)}>
          <summary className="cursor-pointer text-sm text-gray-400">Envío, comisión, IVA y notas</summary>
          <div className="grid grid-cols-3 gap-4 mt-3">
            <Campo label="Envío y otros gastos (€)"><input className="input" inputMode="decimal" value={f.gastos} onChange={(e) => set({ gastos: e.target.value })} /></Campo>
            <Campo label="Comisión de la web (€)"><input className="input" inputMode="decimal" value={f.comision} onChange={(e) => set({ comision: e.target.value })} /></Campo>
            <Campo label="IVA incluido (€)"><input className="input" inputMode="decimal" value={f.iva} onChange={(e) => set({ iva: e.target.value })} /></Campo>
          </div>
          <label className="block mt-3"><span className="label">Notas</span><textarea className="input" rows={2} value={f.notas} onChange={(e) => set({ notas: e.target.value })} /></label>
        </details>

        <div className="col-span-2">
          <span className="label">¿Con qué impresiones lo hiciste? (opcional)</span>
          <p className="text-xs text-gray-500 mb-2">
            {impresiones.length ? `El filamento pasa a ser el real: ${euro(c.filamento)}${filamento ? ` en vez de ${euro(filamento)} calculados` : ''}.` : 'Si las marcas, la ganancia usa el filamento que gastaste de verdad.'}
          </p>
          {opciones.length === 0 ? <p className="text-xs text-gray-500">No hay impresiones libres en el historial.</p> : (
            <div className="rounded-xl border border-ink-600 divide-y divide-ink-700/50 max-h-56 overflow-y-auto">
              {visibles.map(({ entry: e, parecida }) => {
                const on = impresiones.includes(e.id)
                return (
                  <label key={e.id} className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer">
                    <input type="checkbox" className="accent-bambu w-4 h-4 shrink-0" checked={on} onChange={() => setImpresiones(on ? impresiones.filter((x) => x !== e.id) : [...impresiones, e.id])} />
                    <span className="flex-1 min-w-0 truncate">{e.taskName ?? 'Impresión'}</span>
                    {parecida && <span className="chip py-0 text-[10px]">Se parece</span>}
                    <span className="text-xs text-gray-500 tabular-nums shrink-0">{new Date(e.date).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' })} · {Math.round(e.grams)} g</span>
                  </label>
                )
              })}
            </div>
          )}
          {!todas && opciones.length > visibles.length && <button className="mt-2 text-xs text-bambu hover:underline" onClick={() => setTodas(true)}>Ver las {opciones.length} impresiones</button>}
        </div>
      </div>
    </Modal>
  )
}
