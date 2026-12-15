// Cuentas de Nuum Lab (servidor propio en Base44).
// - Entrar: se abre la web de cuentas en una ventana; al llegar a /escritorio se recoge la sesión.
// - Cada usuario guarda su inventario y su calculadora en su cuenta (entidad UserData, solo él y el
//   administrador pueden leerlos). Se suben solos cuando cambian.
// - Si el administrador manda la cuenta a la papelera, la app deja de abrirse con ella.
import { app, BrowserWindow, dialog, safeStorage, session } from 'electron'
import { createHash } from 'crypto'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { hostname } from 'os'
import { join } from 'path'
import type { AccountState, AccountUser } from '../shared/account-types'
export type { AccountState, AccountUser }

// Servidor de cuentas: app NUUMLAB dentro de Vitruno (Base44). Antes era la app 6b210724… (0.0.2–0.0.6).
export const ACCOUNT_APP_ID = '6af3a3f7147fa3ce82ef0926'
export const ACCOUNT_WEB = 'https://vitruno.base44.app'
/** Ruta de la web donde vive Nuum Lab (login del escritorio y gestión de usuarios). */
export const ACCOUNT_PATH = '/nuum'
export const ACCOUNT_PARTITION = 'persist:nuumcuenta'
const API = 'https://base44.app/api'

export type DataKind = 'filamento' | 'calculadora' | 'pedidos'

type Saved = { appId?: string; token?: string; user?: AccountUser; lastSync?: string; pushed?: Partial<Record<DataKind, string>>; records?: Partial<Record<DataKind, string>> }

const file = (): string => join(app.getPath('userData'), 'nuum-cuenta.json')
let saved: Saved = {}
let token: string | null = null
const state: AccountState = { user: null, expired: false, online: true, lastSync: null, lastError: null }
let listener: ((s: AccountState) => void) | null = null

export function onAccountChange(cb: (s: AccountState) => void): void {
  listener = cb
}
const emit = (): void => listener?.({ ...state })

function persist(): void {
  try {
    writeFileSync(file(), JSON.stringify(saved), 'utf-8')
  } catch (e) {
    console.error('[cuenta] No se pudo guardar', e)
  }
}

function encrypt(t: string): string {
  return safeStorage.isEncryptionAvailable() ? 'enc:' + safeStorage.encryptString(t).toString('base64') : 'raw:' + t
}
function decrypt(t: string | undefined): string | null {
  if (!t) return null
  try {
    if (t.startsWith('enc:')) return safeStorage.decryptString(Buffer.from(t.slice(4), 'base64'))
    if (t.startsWith('raw:')) return t.slice(4)
  } catch (e) {
    console.error('[cuenta] No se pudo leer la sesión', e)
  }
  return null
}

export function loadAccount(): AccountState {
  try {
    if (existsSync(file())) saved = JSON.parse(readFileSync(file(), 'utf-8')) as Saved
  } catch {
    saved = {}
  }
  // Sesión y registros de otro servidor de cuentas (versiones anteriores): no valen aquí, hay que volver a entrar.
  if (saved.appId !== ACCOUNT_APP_ID) {
    saved = { appId: ACCOUNT_APP_ID }
    persist()
  }
  token = decrypt(saved.token)
  state.user = token ? saved.user ?? null : null
  state.lastSync = saved.lastSync ?? null
  return { ...state }
}

export const getAccount = (): AccountState => ({ ...state })

class HttpError extends Error {
  constructor(public status: number, msg: string) {
    super(msg)
  }
}

async function api<T>(method: string, path: string, body?: unknown, query?: Record<string, string>): Promise<T> {
  if (!token) throw new HttpError(401, 'Sin sesión')
  const url = new URL(`${API}/apps/${ACCOUNT_APP_ID}/${path}`)
  for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, v)
  let res: Response
  try {
    res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-App-Id': ACCOUNT_APP_ID, Authorization: `Bearer ${token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20000)
    })
  } catch (e) {
    state.online = false
    throw new HttpError(0, 'Sin conexión con el servidor de cuentas.')
  }
  state.online = true
  if (res.status === 401 || res.status === 403) {
    if (path.includes('User/me') || res.status === 401) {
      state.expired = true
      emit()
    }
    throw new HttpError(res.status, 'La sesión ha caducado. Vuelve a entrar.')
  }
  if (!res.ok) throw new HttpError(res.status, `El servidor de cuentas respondió ${res.status}.`)
  const text = await res.text()
  return (text ? JSON.parse(text) : null) as T
}

/** Comprueba la cuenta con el servidor (rol, papelera). Sin conexión se sigue con la última conocida. */
export async function refreshAccount(): Promise<AccountState> {
  if (!token) return getAccount()
  try {
    const me = await api<AccountUser>('GET', 'entities/User/me')
    const admin = me.role === 'admin'
    // El alta y la papelera los guarda solo el administrador (entidad Acceso): nadie se los puede cambiar.
    const acc = admin ? [] : await api<{ email: string; estado?: string }[]>('GET', 'entities/Acceso', undefined, { q: JSON.stringify({ email: String(me.email).toLowerCase() }), limit: '1' })
    const a = acc?.[0]
    state.user = { id: me.id, email: me.email, full_name: me.full_name, role: admin ? 'admin' : 'user', alta: admin || !!a, estado: a?.estado === 'papelera' ? 'papelera' : 'activo' }
    state.expired = false
    saved.user = state.user
    persist()
  } catch (e) {
    if (e instanceof HttpError && e.status !== 0) state.lastError = e.message
  }
  emit()
  return getAccount()
}

/** Abre la web de cuentas para entrar. Devuelve el estado nuevo (user null si se cerró sin entrar). */
export function login(parent: BrowserWindow | null): Promise<AccountState> {
  return new Promise((resolve) => {
    const win = new BrowserWindow({
      width: 480,
      height: 720,
      parent: parent ?? undefined,
      modal: !!parent,
      title: 'Entrar en Nuum Lab',
      autoHideMenuBar: true,
      backgroundColor: '#F4EFE6',
      webPreferences: { partition: ACCOUNT_PARTITION, contextIsolation: true, nodeIntegration: false, sandbox: true }
    })
    let done = false
    const finish = async (t: string | null): Promise<void> => {
      if (done) return
      done = true
      clearInterval(timer)
      if (!win.isDestroyed()) win.close()
      if (t) {
        token = t
        saved.token = encrypt(t)
        saved.records = {}
        state.expired = false
        persist()
        await refreshAccount()
        if (!state.user) {
          token = null
          saved = { appId: ACCOUNT_APP_ID }
          persist()
        }
      }
      resolve(getAccount())
    }
    const timer = setInterval(async () => {
      if (win.isDestroyed()) return
      try {
        const r = (await win.webContents.executeJavaScript(
          `(() => { const el = document.getElementById('nuum-desktop-ready'); if (!el) return null; return { token: localStorage.getItem('base44_access_token') || localStorage.getItem('token') }; })()`
        )) as { token: string | null } | null
        if (r?.token) void finish(r.token)
      } catch {
        /* la página aún está cargando */
      }
    }, 700)
    win.on('closed', () => void finish(null))
    // Los enlaces de Google para entrar se abren dentro de esta misma ventana.
    win.webContents.setWindowOpenHandler(({ url }) => {
      void win.loadURL(url)
      return { action: 'deny' }
    })
    void win.loadURL(`${ACCOUNT_WEB}${ACCOUNT_PATH}/escritorio`)
  })
}

export async function logout(): Promise<AccountState> {
  token = null
  saved = { appId: ACCOUNT_APP_ID }
  state.user = null
  state.expired = false
  state.lastSync = null
  persist()
  try {
    rmSync(file(), { force: true })
    await session.fromPartition(ACCOUNT_PARTITION).clearStorageData()
  } catch (e) {
    console.error('[cuenta] logout', e)
  }
  emit()
  return getAccount()
}

// ── Datos de cada usuario ───────────────────────────────────────────────

type Record_ = { id: string; kind: DataKind; payload: unknown; device?: string; updated_date?: string; owner_id: string }

const hash = (x: unknown): string => createHash('sha1').update(JSON.stringify(x ?? null)).digest('hex')

async function findRecord(kind: DataKind): Promise<Record_ | null> {
  if (!state.user) return null
  const list = await api<Record_[]>('GET', 'entities/UserData', undefined, {
    q: JSON.stringify({ owner_id: state.user.id, kind }),
    sort: '-updated_date',
    limit: '5'
  })
  return list?.[0] ?? null
}

/** Lo guardado en la cuenta para ese tipo de datos (o null si aún no hay nada). */
export async function pullData(kind: DataKind): Promise<{ payload: unknown; device?: string; updated?: string } | null> {
  const r = await findRecord(kind)
  if (!r) return null
  saved.records = { ...saved.records, [kind]: r.id }
  persist()
  return { payload: r.payload, device: r.device, updated: r.updated_date }
}

/** Sube los datos si han cambiado desde la última vez. */
export async function pushData(kind: DataKind, payload: unknown, force = false): Promise<boolean> {
  if (!token || !state.user || state.expired || state.user.estado === 'papelera' || state.user.alta === false) return false
  const h = hash(payload)
  if (!force && saved.pushed?.[kind] === h) return false
  const body = { kind, owner_id: state.user.id, owner_email: state.user.email, payload, device: hostname() }
  let id = saved.records?.[kind]
  try {
    if (!id) id = (await findRecord(kind))?.id
    if (id) await api('PUT', `entities/UserData/${id}`, body)
    else id = (await api<Record_>('POST', 'entities/UserData', body)).id
  } catch (e) {
    // El registro pudo borrarse: se crea de nuevo una vez.
    if (e instanceof HttpError && e.status === 404) id = (await api<Record_>('POST', 'entities/UserData', body)).id
    else {
      state.lastError = e instanceof Error ? e.message : String(e)
      emit()
      throw e
    }
  }
  saved.records = { ...saved.records, [kind]: id }
  saved.pushed = { ...saved.pushed, [kind]: h }
  saved.lastSync = state.lastSync = new Date().toISOString()
  state.lastError = null
  persist()
  emit()
  return true
}

/** Marca como ya subido (tras traer los datos de la cuenta, para no volver a subirlos igual). */
export function markPushed(kind: DataKind, payload: unknown): void {
  saved.pushed = { ...saved.pushed, [kind]: hash(payload) }
  persist()
}

/** Pregunta qué copia usar cuando este PC y la cuenta tienen datos distintos. */
export async function askWhichCopy(parent: BrowserWindow | null, what: string, cloudInfo: string, localInfo: string): Promise<'cloud' | 'local'> {
  const opts = {
    type: 'question' as const,
    title: 'Nuum Lab',
    message: `Tu cuenta ya tiene ${what} guardado.`,
    detail: `En la cuenta: ${cloudInfo}\nEn este PC: ${localInfo}\n\nElige cuál usar. La otra copia se sustituye.`,
    buttons: ['Usar el de la cuenta', 'Usar el de este PC'],
    defaultId: 0,
    cancelId: 1
  }
  const r = parent ? await dialog.showMessageBox(parent, opts) : await dialog.showMessageBox(opts)
  return r.response === 0 ? 'cloud' : 'local'
}
