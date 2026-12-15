// Etiquetas imprimibles por bobina: logo Nuum, QR con el id, marca, material, color y peso.
import QRCode from 'qrcode'
import type { Spool } from '../shared/types'

const U_PATH = 'M14 10V60Q14 74.9117 24.5442 85.4558Q35.0883 96 50 96Q64.9117 96 75.4558 85.4558Q86 74.9117 86 60V14H80V60Q80 72.4264 71.2132 81.2132Q62.4264 90 50 90Q37.5736 90 28.7868 81.2132Q20 72.4264 20 60V10Q20 6 24 6H38Q42 6 42 10V60Q42 63.3137 44.3431 65.6569Q46.6863 68 50 68Q53.3137 68 55.6569 65.6569Q58 63.3137 58 60V10Q58 6 62 6Q66 6 66 10V60Q66 66.6274 61.3137 71.3137Q56.6274 76 50 76Q43.3726 76 38.6863 71.3137Q34 66.6274 34 60V14H28V60Q28 69.1127 34.4437 75.5564Q40.8873 82 50 82Q59.1127 82 65.5564 75.5564Q72 69.1127 72 60V10Q72 6 76 6H90Q94 6 94 10V60Q94 78.2254 81.1127 91.1127Q68.2254 104 50 104Q31.7746 104 18.8873 91.1127Q6 78.2254 6 60V10Q6 6 10 6Q14 6 14 10Z'
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * QR de la etiqueta: enlace a la ficha de la bobina en la web de Nuum Lab. Los datos fijos (marca, color,
 * temperaturas, secado, precio) van dentro del propio enlace, tras el '#': el móvil los enseña sin iniciar
 * sesión y nunca llegan a ningún servidor. Lo que cambia (gramos que quedan) solo se ve entrando con la cuenta.
 * La app de escritorio reconoce el mismo enlace al escanearlo y abre la bobina.
 */
export const SPOOL_URL = 'https://vitruno.base44.app/nuum/bobina/'
export function spoolSheet(s: Spool): Record<string, string | number> {
  const t = s.temp
  const d: Record<string, string | number> = { b: s.brand, m: s.material, t: s.type, c: s.colorName, h: (s.colorHex || '').replace('#', ''), w: Math.round(s.netWeightG) }
  if (s.openedDate) d.o = s.openedDate.slice(0, 10)
  if (t) { d.n = `${t.nozzleMin}-${t.nozzleMax}`; d.e = `${t.bedMin}-${t.bedMax}` }
  if (t?.fan) d.f = t.fan
  if (t?.drying) d.s = t.drying
  if (s.priceEUR) d.p = Math.round(s.priceEUR * 100) / 100
  return d
}
export const qrPayload = (s: Spool): string =>
  SPOOL_URL + encodeURIComponent(s.id) + '#' + Buffer.from(JSON.stringify(spoolSheet(s)), 'utf-8').toString('base64url')

export async function makeLabelsHtml(spools: Spool[]): Promise<string> {
  const cells: string[] = []
  for (const s of spools) {
    const qr = await QRCode.toString(qrPayload(s), { type: 'svg', margin: 0, errorCorrectionLevel: 'L', color: { dark: '#2b1a1f', light: '#ffffff' } })
    cells.push(`<div class="l">
  <div class="q">${qr}</div>
  <div class="t">
    <div class="h"><svg viewBox="0 0 100 100" class="u"><rect width="100" height="100" rx="14" fill="#4A1220"/><g transform="translate(10 8) scale(.8)"><path fill="#EFDDBF" d="${U_PATH}"/></g></svg><b>NUUM LAB</b></div>
    <div class="b">${esc(s.brand)}</div>
    <div class="m">${esc(s.material)}</div>
    <div class="c"><i style="background:${esc(s.colorHex)}"></i>${esc(s.colorName)}</div>
    <div class="w">${Math.round(s.netWeightG)} g · ${esc(s.type)}</div>
  </div>
</div>`)
  }
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@page{size:A4 portrait;margin:8mm}*{box-sizing:border-box}
body{margin:0;font-family:Inter,Segoe UI,Arial,sans-serif;color:#2b1a1f}
.g{display:grid;grid-template-columns:repeat(3,62mm);gap:3mm 4mm;justify-content:center}
.l{width:62mm;height:36mm;border:.3mm dashed #b8aca2;border-radius:2.5mm;padding:3mm;display:flex;gap:3mm;align-items:center;break-inside:avoid}
.q{width:25mm;height:25mm;flex:none}.q svg{width:100%;height:100%}
.t{min-width:0;flex:1}.h{display:flex;align-items:center;gap:1.5mm;font-size:7pt;letter-spacing:.4pt;color:#4A1220;margin-bottom:1.5mm}.u{width:5mm;height:5mm}
.b{font-size:7.5pt;color:#7d706a}.m{font-size:10.5pt;font-weight:700;line-height:1.1;margin:.3mm 0}
.c{font-size:8.5pt;display:flex;align-items:center;gap:1.2mm}.c i{display:inline-block;width:3mm;height:3mm;border-radius:50%;border:.2mm solid #b8aca2}
.w{font-size:7pt;color:#7d706a;margin-top:.8mm}
</style></head><body><div class="g">${cells.join('')}</div></body></html>`
}
