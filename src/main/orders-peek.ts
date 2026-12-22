// Resumen de pedidos para la pantalla de Inicio.
// La página de pedidos es el artefacto de claude.ai que se ve en la pestaña Pedidos; aquí se lee su
// lista desde el marco del artefacto, sin tocar nada.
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

// La página guarda su lista en una variable de bloque (no se ve desde fuera), así que se lee de
// window.nuumPedidos si la página la ofrece o, si no, de la copia que deja en su localStorage.
// Las fotos son rutas propias de la página: se traen como miniaturas para poder enseñarlas en Inicio.
export const READ = `(async () => {
  try {
    let lista = null;
    if (typeof window.nuumPedidos === 'function') lista = window.nuumPedidos();
    if (!Array.isArray(lista)) { try { lista = (JSON.parse(localStorage.getItem('nuum-pedidos')) || {}).pedidos } catch (e) {} }
    if (!Array.isArray(lista)) return null;
    const minis = window.__nuumMinis || (window.__nuumMinis = {});
    const mini = (src) => new Promise((ok) => {
      if (typeof src !== 'string' || !src) return ok(null);
      if (minis[src]) return ok(minis[src]);
      const im = new Image(), fin = setTimeout(() => ok(null), 4000);
      im.onload = () => { clearTimeout(fin); try {
        const c = document.createElement('canvas'); c.width = c.height = 72;
        const k = Math.max(72 / im.naturalWidth, 72 / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 72, 72); x.drawImage(im, (72 - w) / 2, (72 - h) / 2, w, h);
        ok(minis[src] = c.toDataURL('image/jpeg', 0.8)) } catch (e) { ok(null) } };
      im.onerror = () => { clearTimeout(fin); ok(null) };
      im.src = src;
    });
    const abiertos = lista.filter((p) => p.estado !== 'hecho').slice(-12);
    const fotos = new Map(await Promise.all(abiertos.map(async (p) => [p.id, await mini(p.foto)])));
    return JSON.stringify(lista.map((p) => ({ id: p.id, titulo: p.titulo || '', cliente: p.cliente || '', estado: p.estado || 'pendiente', creado: p.creado || null, cambio: p.cambio || null, foto: fotos.get(p.id) || null, cantidad: p.cantidad || 1, fecha: p.fecha || '' })));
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
