import React, { useEffect, useRef, useState } from 'react'
import { RotateCw, ExternalLink, ArrowLeft, LogIn } from 'lucide-react'

// Página de pedidos de claude.ai (artifact «Nuum Lab · Pedidos»). Dentro de claude.ai el botón
// «Enviar a Claude» sigue despertando al hilo de pedidos, igual que en el navegador.
export const ORDERS_URL = 'https://claude.ai/artifact/8qZwRGg12Qz6CwSLxvYrTs'

type WebviewEl = HTMLElement & {
  reload: () => void
  goBack: () => void
  canGoBack: () => boolean
  getURL: () => string
  loadURL: (url: string) => Promise<void>
}

export function Orders(): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const view = useRef<WebviewEl | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [offPage, setOffPage] = useState(false)

  useEffect(() => {
    if (!box.current || view.current) return
    const w = document.createElement('webview') as WebviewEl
    w.setAttribute('partition', 'persist:claude')
    w.setAttribute('allowpopups', 'true')
    w.setAttribute('src', ORDERS_URL)
    w.style.width = '100%'
    w.style.height = '100%'
    w.style.background = '#f4efe6'
    const onStart = (): void => { setLoading(true); setFailed(false) }
    const onStop = (): void => {
      setLoading(false)
      try { setOffPage(!w.getURL().startsWith(ORDERS_URL)) } catch { /* aún sin cargar */ }
    }
    const onFail = (e: Event): void => {
      const code = (e as Event & { errorCode?: number }).errorCode
      if (code !== -3) { setFailed(true); setLoading(false) } // -3 = navegación cancelada (redirecciones)
    }
    w.addEventListener('did-start-loading', onStart)
    w.addEventListener('did-stop-loading', onStop)
    w.addEventListener('did-fail-load', onFail)
    box.current.appendChild(w)
    view.current = w
  }, [])

  const reload = (): void => { setFailed(false); view.current?.reload() }
  const home = (): void => { void view.current?.loadURL(ORDERS_URL) }

  return (
    <div className="h-full flex flex-col">
      <div className="px-8 py-2.5 border-b border-ink-700/50 flex items-center gap-2 text-sm">
        {offPage && (
          <button className="btn-ghost !py-1.5" onClick={home}><ArrowLeft size={15} /> Volver a pedidos</button>
        )}
        <button className="btn-ghost !py-1.5" onClick={reload} title="Recargar la página de pedidos"><RotateCw size={15} className={loading ? 'animate-spin' : ''} /> Recargar</button>
        <span className="flex-1 text-xs text-gray-500">
          {loading ? 'Cargando tu página de pedidos de claude.ai…' : ''}
        </span>
        <button className="btn-ghost !py-1.5" onClick={() => window.open(ORDERS_URL)} title="Abrir en el navegador"><ExternalLink size={15} /> Navegador</button>
      </div>
      <div className="relative flex-1 min-h-0">
        <div ref={box} className="absolute inset-0" />
        {failed && (
          <div className="absolute inset-0 flex items-center justify-center bg-ink-900/90">
            <div className="card p-6 max-w-md text-center space-y-3">
              <LogIn className="mx-auto text-bambu" size={28} />
              <div className="font-semibold">No se pudo abrir la página de pedidos</div>
              <p className="text-sm text-gray-400">Revisa la conexión a Internet. La primera vez tienes que iniciar sesión en claude.ai con tu cuenta; la app lo recuerda después.</p>
              <button className="btn-primary" onClick={reload}><RotateCw size={15} /> Reintentar</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
