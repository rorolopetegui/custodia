import { clsx } from 'clsx'
import { Eraser, PenLine } from 'lucide-react'
import SignaturePad from 'signature_pad'
import { useEffect, useLayoutEffect, useRef } from 'react'

interface CampoFirmaProps {
  etiqueta: string
  valor: string | null
  onChange: (firma: string | null) => void
  error?: string
  deshabilitado?: boolean
}

const ALTO = 160

/** Firma manuscrita con dedo, lápiz o mouse. Devuelve un PNG en data URL. */
export function CampoFirma({ etiqueta, valor, onChange, error, deshabilitado }: CampoFirmaProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const padRef = useRef<SignaturePad | null>(null)
  const ultimoValor = useRef<string | null>(null)
  const onChangeRef = useRef(onChange)
  useLayoutEffect(() => {
    onChangeRef.current = onChange
  })

  // Crea el pad una sola vez y lo ajusta al ancho del contenedor (y a la densidad de píxeles).
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const pad = new SignaturePad(canvas, { penColor: '#0f2a4a', minWidth: 0.8, maxWidth: 2.4 })
    padRef.current = pad

    const ajustar = () => {
      if (canvas.offsetWidth === 0) return // oculto o desmontándose: no hay nada que redibujar
      const ratio = Math.max(window.devicePixelRatio || 1, 1)
      const datos = pad.isEmpty() ? null : pad.toDataURL()
      canvas.width = canvas.offsetWidth * ratio
      canvas.height = ALTO * ratio
      canvas.getContext('2d')?.scale(ratio, ratio)
      pad.clear()
      if (datos) pad.fromDataURL(datos, { width: canvas.offsetWidth, height: ALTO }).catch(() => {})
    }
    ajustar()
    const observador = new ResizeObserver(ajustar)
    observador.observe(canvas)

    const alTerminar = () => {
      const firma = pad.isEmpty() ? null : pad.toDataURL('image/png')
      ultimoValor.current = firma
      onChangeRef.current(firma)
    }
    pad.addEventListener('endStroke', alTerminar)

    return () => {
      observador.disconnect()
      pad.removeEventListener('endStroke', alTerminar)
      pad.off()
      padRef.current = null
    }
  }, [])

  // Dibuja el valor que llega desde afuera (p. ej. al cargar un borrador guardado).
  useEffect(() => {
    const pad = padRef.current
    const canvas = canvasRef.current
    if (!pad || !canvas || valor === ultimoValor.current) return
    ultimoValor.current = valor
    pad.clear()
    if (valor) pad.fromDataURL(valor, { width: canvas.offsetWidth, height: ALTO }).catch(() => {})
  }, [valor])

  useEffect(() => {
    if (!padRef.current) return
    if (deshabilitado) padRef.current.off()
    else padRef.current.on()
  }, [deshabilitado])

  const limpiar = () => {
    padRef.current?.clear()
    ultimoValor.current = null
    onChange(null)
  }

  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-slate-700">{etiqueta}</span>
        {valor && !deshabilitado && (
          <button
            type="button"
            onClick={limpiar}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <Eraser className="size-3.5" aria-hidden /> Borrar
          </button>
        )}
      </div>
      <div
        className={clsx(
          'relative overflow-hidden rounded-lg bg-white ring-1 ring-inset',
          error ? 'ring-red-400' : 'ring-slate-300',
          deshabilitado && 'bg-slate-50',
        )}
      >
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={`${etiqueta}: área para firmar`}
          className="block w-full touch-none"
          style={{ height: ALTO }}
        />
        {!valor && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-sm text-slate-400">
            <PenLine className="size-4" aria-hidden /> Firmar acá
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-6 bottom-8 border-b border-dashed border-slate-300" />
      </div>
      {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
    </div>
  )
}
