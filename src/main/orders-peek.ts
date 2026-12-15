// Resumen de pedidos para la pantalla de Inicio.
// La página de pedidos es el artefacto de claude.ai que se ve en la pestaña Pedidos; aquí se lee su
// lista (variable `datos` de la página) desde el marco del artefacto, sin tocar nada.
import { app, type WebContents } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { OrderSummary } from '../shared/orders'

const cacheFile = (): string => join(app.getPath('userData'), 'nuum-pedidos-resumen.json')
let current: OrderSummary | null = null
let listener: ((o: OrderSummary) => void) | null = null
const watched = new Set<WebContents>()

export function onOrders(cb: (o: OrderSummary) => void): void {
  listener = cb
}

export function getOrders(): OrderSummary | null {
  if (current) return current
  try {
    if (existsSync(cacheFile())) current = JSON.parse(readFileSync(cacheFile(), 'utf-8')) as OrderSummary
  } catch {
    current = null
  }
  return current
}

const READ = `(() => {
  try {
    if (typeof datos === 'undefined' || !datos || !Array.isArray(datos.pedidos)) return null;
    return JSON.stringify(datos.pedidos.map((p) => ({ id: p.id, titulo: p.titulo || '', cliente: p.cliente || '', estado: p.estado || 'pendiente', creado: p.creado || null, cambio: p.cambio || null, foto: p.foto || null })));
  } catch (e) { return null }
})()`

async function peek(wc: WebContents): Promise<void> {
  if (wc.isDestroyed()) return
  for (const frame of wc.mainFrame.framesInSubtree) {
    try {
      const out = (await frame.executeJavaScript(READ)) as string | null
      if (!out) continue
      const pedidos = JSON.parse(out) as OrderSummary['pedidos']
      const next: OrderSummary = { pedidos, leido: new Date().toISOString() }
      if (current && JSON.stringify(current.pedidos) === JSON.stringify(pedidos)) { current.leido = next.leido; return }
      current = next
      try { writeFileSync(cacheFile(), JSON.stringify(next), 'utf-8') } catch { /* no pasa nada */ }
      listener?.(next)
      return
    } catch {
      /* marco aún cargando o de otro origen sin la variable */
    }
  }
}

/** Vigila la vista de pedidos: lee la lista al cargar y cada 20 s. */
export function watchOrdersWebview(wc: WebContents): void {
  if (watched.has(wc)) return
  watched.add(wc)
  const tick = (): void => void peek(wc)
  wc.on('did-finish-load', () => setTimeout(tick, 4000))
  wc.on('did-frame-finish-load', () => setTimeout(tick, 2500))
  const timer = setInterval(tick, 20_000)
  wc.once('destroyed', () => { clearInterval(timer); watched.delete(wc) })
}
