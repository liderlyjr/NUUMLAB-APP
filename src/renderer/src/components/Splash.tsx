import React, { useEffect, useState } from 'react'

const START = Date.now()
const MIN_MS = 2300
const U_PATH = 'M14 10V60Q14 74.9117 24.5442 85.4558Q35.0883 96 50 96Q64.9117 96 75.4558 85.4558Q86 74.9117 86 60V14H80V60Q80 72.4264 71.2132 81.2132Q62.4264 90 50 90Q37.5736 90 28.7868 81.2132Q20 72.4264 20 60V10Q20 6 24 6H38Q42 6 42 10V60Q42 63.3137 44.3431 65.6569Q46.6863 68 50 68Q53.3137 68 55.6569 65.6569Q58 63.3137 58 60V10Q58 6 62 6Q66 6 66 10V60Q66 66.6274 61.3137 71.3137Q56.6274 76 50 76Q43.3726 76 38.6863 71.3137Q34 66.6274 34 60V14H28V60Q28 69.1127 34.4437 75.5564Q40.8873 82 50 82Q59.1127 82 65.5564 75.5564Q72 69.1127 72 60V10Q72 6 76 6H90Q94 6 94 10V60Q94 78.2254 81.1127 91.1127Q68.2254 104 50 104Q31.7746 104 18.8873 91.1127Q6 78.2254 6 60V10Q6 6 10 6Q14 6 14 10Z'

/** Bienvenida corta con el logo de Nuum al abrir la app (y mientras cargan los datos). */
export function Splash({ ready }: { ready: boolean }): React.JSX.Element | null {
  const [minDone, setMinDone] = useState(Date.now() - START >= MIN_MS)
  const [gone, setGone] = useState(false)
  useEffect(() => {
    const a = setTimeout(() => setMinDone(true), Math.max(0, MIN_MS - (Date.now() - START)))
    return () => clearTimeout(a)
  }, [])
  const leaving = ready && minDone
  useEffect(() => {
    if (!leaving) return
    const b = setTimeout(() => setGone(true), 450)
    return () => clearTimeout(b)
  }, [leaving])
  if (gone) return null
  return (
    <div
      className={`fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[#4a1220] transition-opacity duration-500 ${leaving ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
    >
      {/* La U se arma: primero se dibuja su contorno, capa a capa, y luego se rellena. */}
      <svg viewBox="0 0 100 110" className="splash-u w-56 h-56" role="img" aria-label="Nuum Lab">
        <path d={U_PATH} pathLength={1} className="splash-u-trazo" fill="none" stroke="#EFDDBF" strokeWidth={1.2} strokeLinejoin="round" />
        <path d={U_PATH} className="splash-u-relleno" fill="#EFDDBF" />
      </svg>
      <div className="splash-text mt-8 text-[#efddbf] text-3xl font-semibold tracking-wide">Nuum Lab</div>
      <div className="splash-text mt-2 text-[#efddbf]/70 text-base">Entre dos, capa a capa.</div>
    </div>
  )
}
