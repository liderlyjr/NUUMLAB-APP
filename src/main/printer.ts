import mqtt from 'mqtt'
import type { MqttClient } from 'mqtt'
import type { AmsState, PrinterSettings } from '../shared/types'
import { mergeAmsReport } from '../shared/ams-report'

type Listener = (state: AmsState) => void

let client: MqttClient | null = null
let listener: Listener | null = null
let lastState: AmsState = { connected: false, trays: [] }
let currentSettings: PrinterSettings | null = null

export function onAmsState(cb: Listener): void {
  listener = cb
}

function emit(patch: Partial<AmsState>): void {
  lastState = { ...lastState, ...patch, lastUpdate: new Date().toISOString() }
  listener?.(lastState)
}

export function getAmsState(): AmsState {
  return lastState
}

function num(v: unknown): number | undefined {
  if (v === undefined || v === null || v === '') return undefined
  const n = Number(v)
  return Number.isFinite(n) ? n : undefined
}

function parseReport(payload: any): void {
  const print = payload?.print
  if (!print) return

  // --- Canlı baskı durumu (kısmi mesajlarda birikir) ---
  const prev = lastState.print ?? {}
  const ps = { ...prev }
  let printChanged = false
  const set = <K extends keyof typeof ps>(key: K, val: (typeof ps)[K] | undefined): void => {
    if (val !== undefined && val !== ps[key]) {
      ps[key] = val
      printChanged = true
    }
  }
  if (typeof print.gcode_state === 'string') set('state', print.gcode_state)
  set('percent', num(print.mc_percent))
  set('remainingMin', num(print.mc_remaining_time))
  set('layer', num(print.layer_num))
  set('totalLayers', num(print.total_layer_num))
  set('nozzleTemp', num(print.nozzle_temper))
  set('nozzleTarget', num(print.nozzle_target_temper))
  set('bedTemp', num(print.bed_temper))
  set('bedTarget', num(print.bed_target_temper))
  set('chamberTemp', num(print.chamber_temper))
  set('speedLevel', num(print.spd_lvl))
  if (typeof print.subtask_name === 'string' && print.subtask_name) set('taskName', print.subtask_name)
  else if (typeof print.gcode_file === 'string' && print.gcode_file) set('taskName', print.gcode_file)
  if (print.ams && print.ams.tray_now !== undefined) {
    const at = num(print.ams.tray_now)
    // 254/255 = harici makara / yok
    set('activeTray', at !== undefined && at < 250 ? at : undefined)
  }
  if (printChanged) emit({ print: ps, connected: true })

  // La A1 y la P1 solo mandan lo que cambia: cada mensaje se suma a lo que ya se sabía de cada ranura.
  if (print.ams) {
    const trays = mergeAmsReport(lastState.trays, print.ams)
    if (trays) emit({ trays, connected: true, error: undefined })
  }
}

let currentSerial: string | null = null

/** LAN ve Cloud için ortak MQTT bağlantısı kurar. */
function startMqtt(opts: {
  url: string
  username: string
  password: string
  serial: string
}): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    // Otra impresora: sus ranuras no tienen nada que ver con las de la anterior.
    if (currentSerial && currentSerial !== opts.serial) lastState = { ...lastState, trays: [], print: undefined }
    disconnectPrinter()
    currentSerial = opts.serial
    let settled = false

    try {
      client = mqtt.connect(opts.url, {
        username: opts.username,
        password: opts.password,
        reconnectPeriod: 5000,
        connectTimeout: 8000,
        rejectUnauthorized: false,
        protocol: 'mqtts'
      })
    } catch (e: any) {
      resolve({ ok: false, error: String(e?.message ?? e) })
      return
    }

    const reportTopic = `device/${opts.serial}/report`
    const requestTopic = `device/${opts.serial}/request`

    client.on('connect', () => {
      client?.subscribe(reportTopic, () => {
        client?.publish(requestTopic, JSON.stringify({ pushing: { sequence_id: '0', command: 'pushall' } }))
      })
      emit({ connected: true, error: undefined })
      if (!settled) {
        settled = true
        resolve({ ok: true })
      }
    })

    client.on('message', (_topic, message) => {
      try {
        parseReport(JSON.parse(message.toString()))
      } catch {
        /* parse hatası yoksay */
      }
    })

    client.on('error', (err) => {
      emit({ connected: false, error: String(err?.message ?? err) })
      if (!settled) {
        settled = true
        resolve({ ok: false, error: String(err?.message ?? err) })
      }
    })

    client.on('close', () => {
      emit({ connected: false })
    })

    setTimeout(() => {
      if (!settled) {
        settled = true
        resolve({ ok: false, error: 'La impresora no contesta (tiempo agotado)' })
      }
    }, 9000)
  })
}

/** Yerel ağ (LAN) bağlantısı: aynı ağda, access code ile. */
export function connectPrinter(settings: PrinterSettings): Promise<{ ok: boolean; error?: string }> {
  currentSettings = settings
  if (!settings.ip || !settings.accessCode || !settings.serial) {
    return Promise.resolve({ ok: false, error: 'Faltan la IP, el número de serie o el código de acceso' })
  }
  return startMqtt({
    url: `mqtts://${settings.ip}:8883`,
    username: 'bblp',
    password: settings.accessCode,
    serial: settings.serial
  })
}

/** Bambu Cloud bağlantısı: herhangi bir ağdan, hesap token'ı ile. */
export function connectCloud(opts: {
  serial: string
  uid: number
  token: string
  region: 'global' | 'china'
}): Promise<{ ok: boolean; error?: string }> {
  if (!opts.serial || !opts.uid || !opts.token) {
    return Promise.resolve({ ok: false, error: 'Para conectar por la nube hace falta iniciar sesión y elegir impresora' })
  }
  const host = opts.region === 'china' ? 'cn.mqtt.bambulab.com' : 'us.mqtt.bambulab.com'
  return startMqtt({
    url: `mqtts://${host}:8883`,
    username: `u_${opts.uid}`,
    password: opts.token,
    serial: opts.serial
  })
}

export function disconnectPrinter(): void {
  if (client) {
    try {
      client.end(true)
    } catch {
      /* yoksay */
    }
    client = null
  }
  emit({ connected: false, trays: lastState.trays })
}

export function refreshPrinter(): void {
  if (client && currentSerial) {
    client.publish(
      `device/${currentSerial}/request`,
      JSON.stringify({ pushing: { sequence_id: '0', command: 'pushall' } })
    )
  }
}
