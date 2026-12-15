import React, { useEffect, useRef, useState } from 'react'
import { RotateCw } from 'lucide-react'

// Administración de usuarios: la web de cuentas de Nuum Lab (solo la ve el administrador).
export const ACCOUNT_WEB = 'https://vitruno.base44.app'

type WebviewEl = HTMLElement & { reload: () => void }

export function Users(): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const view = useRef<WebviewEl | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!box.current || view.current) return
    const w = document.createElement('webview') as WebviewEl
    w.setAttribute('partition', 'persist:nuumcuenta')
    w.setAttribute('src', ACCOUNT_WEB + '/nuum/cuenta')
    w.style.width = '100%'
    w.style.height = '100%'
    w.style.background = '#f4efe6'
    w.addEventListener('did-start-loading', () => setLoading(true))
    w.addEventListener('did-stop-loading', () => setLoading(false))
    box.current.appendChild(w)
    view.current = w
  }, [])

  return (
    <div className="h-full flex flex-col">
      <div className="px-8 py-2.5 border-b border-ink-700/50 flex items-center gap-2 text-sm">
        <button className="btn-ghost !py-1.5" onClick={() => view.current?.reload()}><RotateCw size={15} className={loading ? 'animate-spin' : ''} /> Recargar</button>
        <span className="flex-1 text-xs text-gray-500">Crea usuarios, cambia su rol o mándalos a la papelera (se pueden recuperar durante 30 días).</span>
      </div>
      <div ref={box} className="flex-1 min-h-0" />
    </div>
  )
}
