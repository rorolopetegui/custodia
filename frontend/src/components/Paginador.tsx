import { ChevronLeft, ChevronRight } from 'lucide-react'

import { Boton } from './ui'

interface PaginadorProps {
  total: number
  limite: number
  desde: number
  onCambiar: (desde: number) => void
}

export function Paginador({ total, limite, desde, onCambiar }: PaginadorProps) {
  if (total <= limite) return null
  const hasta = Math.min(desde + limite, total)
  return (
    <nav
      className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-sm text-slate-600"
      aria-label="Paginación"
    >
      <p>
        <span className="font-medium text-slate-900">{desde + 1}</span>–
        <span className="font-medium text-slate-900">{hasta}</span> de{' '}
        <span className="font-medium text-slate-900">{total}</span>
      </p>
      <div className="flex gap-2">
        <Boton
          variante="secundario"
          tamaño="sm"
          icono={<ChevronLeft className="size-4" aria-hidden />}
          disabled={desde === 0}
          onClick={() => onCambiar(Math.max(0, desde - limite))}
        >
          Anterior
        </Boton>
        <Boton
          variante="secundario"
          tamaño="sm"
          disabled={hasta >= total}
          onClick={() => onCambiar(desde + limite)}
        >
          Siguiente <ChevronRight className="size-4" aria-hidden />
        </Boton>
      </div>
    </nav>
  )
}
