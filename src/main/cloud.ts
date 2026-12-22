import type { CloudTask, BoundDevice } from '../shared/types'
import { normalizeHex } from '../shared/filament-match'

type Region = 'global' | 'china'

function base(region: Region): string {
  return region === 'china' ? 'https://api.bambulab.cn' : 'https://api.bambulab.com'
}

const COMMON_HEADERS = {
  'Content-Type': 'application/json',
  Accept: 'application/json',
  'User-Agent': 'bambu-filament-control/0.1'
}

export interface LoginResult {
  ok: boolean
  token?: string
  /** E-postaya/uygulamaya doğrulama kodu gönderildi, kod ile tekrar dene */
  needCode?: boolean
  /** Kod, authenticator (TFA) uygulamasından alınmalı */
  needTfa?: boolean
  error?: string
}

/** Inicio de sesión Bambu Cloud: admite contraseña o cuenta social mediante código enviado por Bambu. */
export async function cloudLogin(account: string, password: string, region: Region): Promise<LoginResult> {
  try {
    const res = await fetch(`${base(region)}/v1/user-service/user/login`, {
      method: 'POST',
      headers: COMMON_HEADERS,
      body: JSON.stringify({ account, password })
    })
    if (!res.ok) {
      const txt = await res.text().catch(() => '')
      return { ok: false, error: `No se pudo entrar (${res.status}). ${txt.slice(0, 200)}` }
    }
    const data: any = await res.json()
    if (data.accessToken) return { ok: true, token: data.accessToken }
    if (data.loginType === 'verifyCode') return { ok: false, needCode: true }
    if (data.loginType === 'tfa' || data.tfaKey) return { ok: false, needTfa: true }
    return { ok: false, error: 'Respuesta inesperada de Bambu. ¿Es correcta la región (global o China)?' }
  } catch (e: any) {
    return { ok: false, error: String(e?.message ?? e) }
  }
}

/** Adım 2: doğrulama kodu ile giriş (e-posta kodu veya authenticator kodu). */
export async function cloudLoginCode(account: string, code: string, region: Region): Promise<LoginResult> {
  try {
    const res = await fetch(`${base(region)}/v1/user-service/user/login`, {
      method: 'POST',
      headers: COMMON_HEADERS,
      body: JSON.stringify({ account, code })
    })
    if (!res.ok) {
      const txt = await res.text().catch(() => '')
      return { ok: false, error: `No se pudo comprobar el código (${res.status}). ${txt.slice(0, 200)}` }
    }
    const data: any = await res.json()
    if (data.accessToken) return { ok: true, token: data.accessToken }
    return { ok: false, error: 'Bambu no aceptó el código.' }
  } catch (e: any) {
    return { ok: false, error: String(e?.message ?? e) }
  }
}

/** Cloud MQTT kullanıcı adı için user id (uid) al. */
export async function cloudUid(token: string, region: Region): Promise<{ ok: boolean; uid?: number; error?: string }> {
  try {
    const res = await fetch(`${base(region)}/v1/design-user-service/my/preference`, {
      headers: { ...COMMON_HEADERS, Authorization: `Bearer ${token}` }
    })
    if (!res.ok) return { ok: false, error: `No se pudo leer el perfil (${res.status}).` }
    const data: any = await res.json()
    const uid = Number(data?.uid)
    if (!Number.isFinite(uid) || uid <= 0) return { ok: false, error: 'No se encontró tu usuario de Bambu.' }
    return { ok: true, uid }
  } catch (e: any) {
    return { ok: false, error: String(e?.message ?? e) }
  }
}

/** Bambu Cloud'a bağlı yazıcıları listele. */
export async function cloudDevices(
  token: string,
  region: Region
): Promise<{ ok: boolean; devices?: BoundDevice[]; expired?: boolean; error?: string }> {
  try {
    const res = await fetch(`${base(region)}/v1/iot-service/api/user/bind`, {
      headers: { ...COMMON_HEADERS, Authorization: `Bearer ${token}` }
    })
    if (res.status === 401 || res.status === 403) return { ok: false, expired: true, error: 'La sesión de Bambu ha caducado.' }
    if (!res.ok) return { ok: false, error: `No se pudieron leer las impresoras (${res.status}).` }
    const data: any = await res.json()
    const list: any[] = Array.isArray(data?.devices) ? data.devices : []
    const devices: BoundDevice[] = list.map((d) => ({
      serial: String(d.dev_id ?? ''),
      name: String(d.name ?? d.dev_id ?? 'Impresora'),
      online: !!d.online
    }))
    return { ok: true, devices }
  } catch (e: any) {
    return { ok: false, error: String(e?.message ?? e) }
  }
}

export interface TasksResult {
  ok: boolean
  tasks?: CloudTask[]
  /** Token süresi dolmuş, tekrar giriş gerekli */
  expired?: boolean
  error?: string
}

/** Geçmiş baskı görevlerini (gram + filament) çek. */
export async function cloudTasks(token: string, region: Region, limit = 50): Promise<TasksResult> {
  try {
    const res = await fetch(`${base(region)}/v1/user-service/my/tasks?limit=${limit}`, {
      headers: { ...COMMON_HEADERS, Authorization: `Bearer ${token}` }
    })
    if (res.status === 401 || res.status === 403) return { ok: false, expired: true, error: 'La sesión de Bambu ha caducado.' }
    if (!res.ok) {
      const txt = await res.text().catch(() => '')
      return { ok: false, error: `No se pudieron leer las impresiones (${res.status}). ${txt.slice(0, 200)}` }
    }
    const data: any = await res.json()
    const hits: any[] = Array.isArray(data?.hits) ? data.hits : []
    const tasks: CloudTask[] = hits.map((h) => {
      const filaments = Array.isArray(h.amsDetailMapping)
        ? h.amsDetailMapping.map((m: any) => ({
            type: m.filamentType,
            // targetColor = color de la bobina que se usó; sourceColor = el que tenía el proyecto en el laminador.
            color: normalizeHex(String(m.targetColor || m.sourceColor || '')),
            grams: typeof m.weight === 'number' ? m.weight : undefined,
            // Ranura global del AMS usada (0-15); 254/255 = bobina externa.
            trayIndex: Number.isInteger(m.ams) && m.ams >= 0 && m.ams < 64 ? m.ams : undefined
          }))
        : []
      return {
        id: String(h.id ?? h.designId ?? Math.random()),
        title: h.designTitle || h.title || 'Impresión',
        grams: typeof h.weight === 'number' ? h.weight : 0,
        date: h.startTime || h.endTime || new Date().toISOString(),
        device: h.deviceName,
        imageUrl: h.cover,
        status: typeof h.status === 'number' ? h.status : undefined,
        costTime: typeof h.costTime === 'number' ? Math.round(h.costTime / 60) : undefined,
        filaments
      }
    })
    return { ok: true, tasks }
  } catch (e: any) {
    return { ok: false, error: String(e?.message ?? e) }
  }
}
