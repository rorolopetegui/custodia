import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { EstadoInsignia } from '@/components/EstadoInsignia'
import { formatearFechaHora } from '@/lib/formato'
import type { CadenaDetalle } from '@/lib/types'

export function EncabezadoCadena({
  cadena,
  acciones,
}: {
  cadena: CadenaDetalle
  acciones?: ReactNode
}) {
  return (
    <div className="space-y-4">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="size-4" aria-hidden /> Volver al listado
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            Nº de Referencia
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-3xl font-semibold tracking-tight text-slate-900">
              {cadena.nro_referencia}
            </h1>
            <EstadoInsignia estado={cadena.estado} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {cadena.departamento.nombre} · creada el {formatearFechaHora(cadena.creado_en)}
            {cadena.cerrado_en && ` · cerrada el ${formatearFechaHora(cadena.cerrado_en)}`}
          </p>
        </div>
        {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
      </div>
    </div>
  )
}
