export type AccountUser = { id: string; email: string; full_name?: string; role: 'admin' | 'user'; estado?: 'activo' | 'papelera' }
export type AccountState = {
  user: AccountUser | null
  /** La sesión caducó: hay que volver a entrar (los datos siguen en este PC). */
  expired: boolean
  online: boolean
  lastSync: string | null
  lastError: string | null
}
