// Escanear el QR de una etiqueta con la cámara del PC.
import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { X, Camera } from 'lucide-react'

export function ScanQR({ onClose, onText }: { onClose: () => void; onText: (text: string) => boolean }): React.JSX.Element {
  const video = useRef<HTMLVideoElement>(null)
  const [msg, setMsg] = useState('Enseña a la cámara el QR de la etiqueta de la bobina.')
  useEffect(() => {
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setInterval> | null = null
    let done = false
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false })
        if (!video.current) return
        video.current.srcObject = stream
        await video.current.play()
        timer = setInterval(() => {
          const v = video.current
          if (done || !v || !ctx || !v.videoWidth) return
          canvas.width = v.videoWidth
          canvas.height = v.videoHeight
          ctx.drawImage(v, 0, 0)
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
          const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })
          if (!code?.data) return
          if (onText(code.data)) { done = true; onClose() }
          else setMsg('Ese QR no es de una etiqueta de Nuum Lab.')
        }, 250)
      } catch {
        setMsg('No se pudo abrir la cámara. Comprueba que el PC tiene cámara y que Windows deja usarla.')
      }
    })()
    return () => {
      done = true
      if (timer) clearInterval(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [onClose, onText])
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-6" onClick={onClose}>
      <div className="card w-full max-w-lg p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 mb-3">
          <Camera size={18} />
          <h3 className="font-semibold flex-1">Escanear etiqueta</h3>
          <button className="btn-ghost p-1.5" onClick={onClose} aria-label="Cerrar"><X size={16} /></button>
        </div>
        <video ref={video} className="w-full rounded-xl bg-black aspect-video object-cover" muted playsInline />
        <p className="text-sm text-gray-500 mt-3">{msg}</p>
      </div>
    </div>
  )
}
