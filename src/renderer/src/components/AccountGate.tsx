import React, { useState } from 'react'
import { LogIn, LogOut, ShieldOff } from 'lucide-react'
import nuumLogo from '../assets/nuum-logo.svg'
import type { AccountState } from '../../../shared/account-types'

/** Pantalla de entrada: sin cuenta no se abre la app. */
export function AccountGate({ account, onChange }: { account: AccountState; onChange: (s: AccountState) => void }): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const papelera = account.user?.estado === 'papelera'
  const sinAlta = !papelera && account.user?.alta === false
  const entrar = async (): Promise<void> => {
    setBusy(true)
    try { onChange(await window.api.accountLogin()) } finally { setBusy(false) }
  }
  const salir = async (): Promise<void> => onChange(await window.api.accountLogout())
  return (
    <div className="h-full flex items-center justify-center p-8">
      <div className="card p-8 w-full max-w-md text-center">
        <img src={nuumLogo} alt="Nuum Lab" className="w-16 h-16 rounded-2xl mx-auto mb-4" />
        {sinAlta ? (
          <>
            <ShieldOff className="mx-auto text-accent-coral mb-2" />
            <h1 className="text-xl font-bold">Cuenta sin dar de alta</h1>
            <p className="text-sm text-gray-500 mt-2">La cuenta {account.user?.email} existe, pero Nuum Lab aún no la ha dado de alta. Pídeselo y vuelve a entrar.</p>
            <div className="flex justify-center gap-2 mt-6">
              <button className="btn-primary" onClick={() => void window.api.accountRefresh().then(onChange)}>Comprobar otra vez</button>
              <button className="btn-ghost" onClick={() => void salir()}><LogOut size={16} /> Otra cuenta</button>
            </div>
          </>
        ) : papelera ? (
          <>
            <ShieldOff className="mx-auto text-accent-coral mb-2" />
            <h1 className="text-xl font-bold">Cuenta desactivada</h1>
            <p className="text-sm text-gray-500 mt-2">El administrador ha desactivado la cuenta {account.user?.email}. Habla con Nuum Lab si crees que es un error.</p>
            <button className="btn-ghost mt-6 mx-auto" onClick={() => void salir()}><LogOut size={16} /> Entrar con otra cuenta</button>
          </>
        ) : (
          <>
            <h1 className="text-xl font-bold">Bienvenido a Nuum Lab</h1>
            <p className="text-sm text-gray-500 mt-2">Entra con tu cuenta. Tu inventario, tu calculadora y tus pedidos se guardan en ella y los recuperas en cualquier PC.</p>
            <button className="btn-primary mt-6 mx-auto" disabled={busy} onClick={() => void entrar()}><LogIn size={16} /> {busy ? 'Esperando…' : 'Entrar'}</button>
            <p className="text-xs text-gray-500 mt-4">¿No tienes cuenta? Pídesela a Nuum Lab.</p>
          </>
        )}
      </div>
    </div>
  )
}
