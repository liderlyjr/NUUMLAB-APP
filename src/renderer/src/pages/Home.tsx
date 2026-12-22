// Inicio: resumen de todo (calculadora, pedidos, filamento) en una pantalla.
import React, { useEffect, useMemo, useState } from 'react'
import { Calculator as CalcIcon, ClipboardList, Boxes, AlertTriangle, TrendingDown, Scale, Printer, ArrowRight, HandCoins, UserRound, Cloud, CloudOff } from 'lucide-react'
import { useData } from '../state'
import { BigStat } from '../components/ui'
import { ColorSwatch } from '../components/bits'
import { euro } from '../components/PrintCheck'
import { monthlyStats } from '../../../shared/stats'
import { type CalcState } from '../lib/calc'
import { precioProducto } from '../lib/ventas'
import { diasHasta, hoyLocal, resumenVentas, textoPlazo, type Venta } from '../../../shared/ventas'
import { ORDER_STATES, type OrderSummary } from '../../../shared/orders'
import type { AccountState } from '../../../shared/account-types'

type Go = (p: 'calc' | 'pedidos' | 'ventas' | 'panel' | 'envanter' | 'ayarlar' | 'usuarios') => void

const fecha = (ms: number | string | null | undefined): string =>
  ms ? new Date(ms).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }) : ''

function Section({ icon: Icon, title, action, onAction, children }: { icon: React.ElementType; title: string; action: string; onAction: () => void; children: React.ReactNode }): React.JSX.Element {
  return (
    <section className="card p-5 flex flex-col min-h-[260px]">
      <div className="flex items-center justify-between mb-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <span className="w-8 h-8 rounded-lg bg-bambu/10 text-bambu flex items-center justify-center"><Icon size={16} /></span>
          {title}
        </h2>
        <button onClick={onAction} className="flex items-center gap-1 text-xs text-bambu hover:underline">
          {action} <ArrowRight size={13} />
        </button>
      </div>
      <div className="flex-1">{children}</div>
    </section>
  )
}

export function Home({ go, account, admin }: { go: Go; account: AccountState | null; admin: boolean }): React.JSX.Element {
  const { data, ams } = useData()
  const [calc, setCalc] = useState<CalcState | null>(null)
  const [ventas, setVentas] = useState<Venta[]>([])
  const [orders, setOrders] = useState<OrderSummary | null>(null)

  useEffect(() => {
    const load = (): void => void window.api.calcLoad().then((s) => setCalc((s as CalcState) ?? null))
    load()
    const off = window.api.onCalcChanged(load)
    void window.api.ordersGet().then(setOrders)
    const off2 = window.api.onOrders(setOrders)
    const loadSales = (): void => void window.api.salesLoad().then((s) => setVentas(s.ventas))
    loadSales()
    const off3 = window.api.onSalesChanged(loadSales)
    return () => { off(); off2(); off3() }
  }, [])

  // ── Filamento
  const spools = data.spools.filter((s) => !s.archived)
  const total = spools.reduce((a, s) => a + Math.max(0, s.remainingG), 0)
  const low = spools.filter((s) => s.remainingG <= data.settings.lowStockThreshold)
  const month = monthlyStats(data, 1)[0]
  const printing = ams.print?.state === 'RUNNING' || ams.print?.state === 'PAUSE' || ams.print?.state === 'PREPARE'

  // ── Calculadora: productos guardados con su precio con el perfil actual
  const productos = useMemo(() => {
    if (!calc?.productos?.length) return []
    return calc.productos.slice(-5).reverse().map((prod) => {
      const x = precioProducto(prod, calc, data.spools)
      return { id: prod.id, nombre: prod.nombre || 'Sin nombre', unit: x?.r.unit ?? NaN, ganancia: x?.r.gan ?? NaN, q: x?.q ?? 1, modo: prod.modo }
    })
  }, [calc, data.spools])
  const perfil = calc?.perfiles.find((x) => x.id === calc.actual)

  // ── Pedidos
  const ps = orders?.pedidos ?? []
  const count = (k: string): number => ps.filter((p) => p.estado === k).length
  const abiertos = ps.filter((p) => p.estado !== 'hecho')
    .map((p) => ({ ...p, dias: diasHasta(p.fecha) }))
    // Primero lo que tiene fecha de entrega, lo más urgente arriba; después lo último que se movió.
    .sort((a, b) => (a.dias ?? Infinity) - (b.dias ?? Infinity) || (b.cambio ?? b.creado ?? 0) - (a.cambio ?? a.creado ?? 0))
    .slice(0, 5)
  const hechosMes = ps.filter((p) => p.estado === 'hecho' && p.cambio && new Date(p.cambio).getMonth() === new Date().getMonth() && new Date(p.cambio).getFullYear() === new Date().getFullYear()).length

  const vm = resumenVentas(ventas, data, hoyLocal().slice(0, 7))
  const nVentas = `${vm.ventas} ${vm.ventas === 1 ? 'venta' : 'ventas'}`

  const nombre = account?.user?.full_name?.split(' ')[0] || account?.user?.email?.split('@')[0]
  const hora = new Date().getHours()
  const saludo = hora < 7 ? 'Buenas noches' : hora < 14 ? 'Buenos días' : hora < 21 ? 'Buenas tardes' : 'Buenas noches'

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <div className="text-2xl font-bold">{saludo}{nombre ? `, ${nombre}` : ''}</div>
          <div className="text-sm text-gray-500 mt-1">
            {admin && ps.length ? `${ps.length - count('hecho')} pedidos abiertos · ` : ''}
            {spools.length} bobinas · {(total / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} kg de filamento
            {printing && ams.print?.percent !== undefined ? ` · imprimiendo al ${ams.print.percent} %` : ''}
          </div>
        </div>
        {account?.user && (
          <button onClick={() => go('ayarlar')} className="flex items-center gap-2 text-xs text-gray-500 hover:text-gray-300">
            {account.online && !account.expired ? <Cloud size={14} className="text-bambu" /> : <CloudOff size={14} />}
            {account.expired ? 'Sesión caducada' : account.lastSync ? `Guardado en tu cuenta ${new Date(account.lastSync).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}` : 'Cuenta conectada'}
            <UserRound size={14} />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {admin && <BigStat icon={ClipboardList} label="Pedidos pendientes" value={String(ps.length - count('hecho'))} sub={orders ? `${count('diseno')} en diseño · ${count('imprimiendo')} imprimiendo · ${hechosMes} hechos este mes` : 'Abre Pedidos una vez para verlos aquí'} />}
        <button className="text-left h-full" onClick={() => go('ventas')}>
          <BigStat icon={HandCoins} label="Ganancia este mes" value={euro(vm.ganancia)} sub={vm.sinCobrar ? `${nVentas} · te deben ${euro(vm.porCobrar)}` : vm.ventas ? `${nVentas} · todo cobrado` : 'Apunta tus ventas para verla'} />
        </button>
        {!admin && <BigStat icon={Scale} label="Filamento en stock" value={`${(total / 1000).toLocaleString('es-ES', { maximumFractionDigits: 2 })} kg`} sub={`${spools.length} bobinas`} />}
        <BigStat icon={AlertTriangle} label="Poco stock" value={String(low.length)} sub={`≤ ${data.settings.lowStockThreshold} g`} tone={low.length ? 'warn' : undefined} />
        <BigStat icon={TrendingDown} label="Gasto en filamento este mes" value={euro(month?.eur ?? 0)} sub={`${month?.grams ?? 0} g · ${month?.prints ?? 0} impresiones`} />
      </div>

      <div className={`grid grid-cols-1 gap-4 ${admin ? 'xl:grid-cols-3' : 'xl:grid-cols-2'}`}>
        <Section icon={CalcIcon} title="Calculadora" action="Abrir" onAction={() => go('calc')}>
          {productos.length ? (
            <ul className="divide-y divide-ink-700/50">
              {productos.map((p) => (
                <li key={p.id} className="py-2 flex items-center justify-between gap-3 text-sm">
                  <span className="truncate">{p.nombre}</span>
                  <span className="text-right shrink-0">
                    <span className="font-semibold tabular-nums">{Number.isFinite(p.unit) ? euro(p.unit) : '—'}</span>
                    <span className="text-[11px] text-gray-500"> /{p.modo === 'pack' ? 'pack' : 'pieza'}</span>
                    {Number.isFinite(p.ganancia) && <div className="text-[11px] text-gray-500">ganas {euro(p.ganancia)} ({p.q} ud.)</div>}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">Aún no hay productos guardados. Calcula un precio y pulsa «Guardar producto».</p>
          )}
          {perfil && <p className="mt-3 text-[11px] text-gray-500">Perfil «{perfil.nombre}» · precios con la luz del perfil.</p>}
        </Section>

        {admin && <Section icon={ClipboardList} title="Pedidos" action="Ver todos" onAction={() => go('pedidos')}>
          {orders ? (
            <>
              <div className="flex flex-wrap gap-2 mb-3">
                {ORDER_STATES.map(([k, label]) => (
                  <span key={k} className={`px-2.5 py-1 rounded-full text-xs ${k === 'hecho' ? 'bg-bambu/10 text-bambu' : k === 'pendiente' ? 'bg-accent-coral/15 text-accent-coral' : 'bg-ink-700/60 text-gray-300'}`}>
                    {label} · {count(k)}
                  </span>
                ))}
              </div>
              {abiertos.length ? (
                <ul className="divide-y divide-ink-700/50">
                  {abiertos.map((p) => (
                    <li key={p.id} className="py-2 flex items-center gap-3 text-sm">
                      {p.foto ? <img src={p.foto} alt="" className="w-8 h-8 rounded-md object-cover" /> : <span className="w-8 h-8 rounded-md bg-ink-700/60" />}
                      <span className="flex-1 min-w-0">
                        <span className="block truncate">{p.titulo || 'Sin título'}</span>
                        <span className="block text-[11px] text-gray-500 truncate">{p.cliente || '—'}{p.dias === null ? ` · ${fecha(p.cambio ?? p.creado)}` : <span className={p.dias <= 1 ? 'text-accent-coral font-medium' : ''}>{p.dias < 0 ? ` · Atrasado, era ${textoPlazo(p.dias)}` : ` · Entregar ${textoPlazo(p.dias)}`}</span>}</span>
                      </span>
                      <span className="text-[11px] text-gray-400">{ORDER_STATES.find(([k]) => k === p.estado)?.[1] ?? p.estado}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-gray-500">No hay pedidos abiertos. 🎉</p>
              )}
              <p className="mt-3 text-[11px] text-gray-500">Actualizado {new Date(orders.leido).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}</p>
            </>
          ) : (
            <p className="text-sm text-gray-500">Se cargan al abrir la pestaña Pedidos con tu sesión de Claude. Después aparecen aquí solos.</p>
          )}
        </Section>}

        <Section icon={Boxes} title="Filamento" action="Ir al panel" onAction={() => go('panel')}>
          <div className="text-xs text-gray-500 mb-2 flex items-center gap-1.5">
            <Printer size={13} />
            {ams.connected ? (printing ? `Imprimiendo${ams.print?.taskName ? ` «${ams.print.taskName}»` : ''} · ${ams.print?.percent ?? 0} %${ams.print?.remainingMin ? ` · quedan ${ams.print.remainingMin} min` : ''}` : 'Impresora conectada, sin imprimir') : 'Impresora sin conectar'}
          </div>
          {ams.connected && ams.trays.length > 0 && (
            <div className="grid grid-cols-4 gap-2 mb-3">
              {ams.trays.slice(0, 4).map((tr) => (
                <div key={`${tr.unit}-${tr.slot}`} className="rounded-lg bg-ink-800 p-2 text-center">
                  <ColorSwatch hex={tr.empty ? '#ebe3d6' : tr.colorHex ?? '#ebe3d6'} size={22} />
                  <div className="text-[10px] text-gray-500 mt-1 truncate">{tr.empty ? 'Vacío' : tr.type}</div>
                </div>
              ))}
            </div>
          )}
          {low.length ? (
            <>
              <div className="text-xs font-medium text-accent-coral mb-1">Queda poco</div>
              <ul className="divide-y divide-ink-700/50">
                {low.slice(0, 4).map((s) => (
                  <li key={s.id} className="py-1.5 flex items-center gap-2 text-sm">
                    <ColorSwatch hex={s.colorHex} size={16} />
                    <span className="flex-1 truncate">{s.brand} {s.material} · {s.colorName}</span>
                    <span className="tabular-nums text-accent-coral">{Math.round(s.remainingG)} g</span>
                  </li>
                ))}
              </ul>
              <button onClick={() => go('envanter')} className="mt-2 text-xs text-bambu hover:underline">Ver inventario</button>
            </>
          ) : (
            <p className="text-sm text-gray-500">Todo el filamento tiene stock suficiente.</p>
          )}
        </Section>
      </div>
    </div>
  )
}
