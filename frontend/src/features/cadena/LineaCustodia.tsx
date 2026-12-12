import { clsx } from 'clsx'
import { Check, Lock, X } from 'lucide-react'

import { formatearFecha, formatearHora, nombreCompleto } from '@/lib/formato'
import type { CadenaDetalle } from '@/lib/types'

/** Línea de tiempo de quién tuvo la evidencia, desde la escena hasta hoy. */
export function LineaCustodia({ cadena }: { cadena: CadenaDetalle }) {
  const pasos = [
    {
      clave: 'escena',
      icono: Lock,
      color: 'azul' as const,
      titulo: 'Registro de escena cerrado',
      persona: nombreCompleto(cadena.custodio_grado, cadena.custodio_nombre),
      detalle: 'Funcionario de custodia de la escena',
      cuando: `${formatearFecha(cadena.fecha)} ${formatearHora(cadena.hora)}`,
      observaciones: null as string | null,
      indicios: [] as CadenaDetalle['traspasos'][number]['indicios'],
    },
    ...cadena.traspasos.map((t) => ({
      clave: String(t.id),
      icono: t.aceptado ? Check : X,
      color: t.aceptado ? ('verde' as const) : ('rojo' as const),
      titulo: `${t.tipo === 'laboratorio' ? 'Recepción en laboratorio' : 'Traspaso'} ${t.orden}: ${t.aceptado ? 'aceptado' : 'rechazado'}`,
      persona: nombreCompleto(t.recibe_grado, t.recibe_nombre),
      detalle: `${t.laboratorio ?? t.recibe_dependencia} · entregó ${nombreCompleto(t.entrega_grado, t.entrega_nombre)}`,
      cuando: `${formatearFecha(t.fecha)} ${formatearHora(t.hora)}`,
      observaciones: t.observaciones,
      indicios: t.indicios,
    })),
  ]

  return (
    <ol className="relative">
      {pasos.map((paso, i) => {
        const Icono = paso.icono
        const ultimo = i === pasos.length - 1
        return (
          <li key={paso.clave} className="relative flex gap-4 pb-6 last:pb-0">
            {!ultimo && (
              <span className="absolute top-9 bottom-0 left-4 w-px bg-slate-200" aria-hidden />
            )}
            <span
              className={clsx(
                'relative z-[1] grid size-8 shrink-0 place-items-center rounded-full ring-4 ring-white',
                paso.color === 'azul' && 'bg-brand-600 text-white',
                paso.color === 'verde' && 'bg-emerald-500 text-white',
                paso.color === 'rojo' && 'bg-red-500 text-white',
              )}
            >
              <Icono className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="text-sm font-semibold text-slate-900">{paso.titulo}</p>
                <time className="text-xs whitespace-nowrap text-slate-500">{paso.cuando}</time>
              </div>
              <p className="text-sm text-slate-700">{paso.persona}</p>
              <p className="text-xs text-slate-500">{paso.detalle}</p>
              {paso.indicios.length > 0 && (
                <ul className="mt-2 space-y-1 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  {paso.indicios.map((x, j) => (
                    <li key={j}>
                      <span className="font-semibold text-slate-800">{x.cantidad} ×</span>{' '}
                      {x.descripcion}
                      {x.estudio && (
                        <span className="block text-slate-500">Estudio: {x.estudio}</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {paso.observaciones && (
                <p
                  className={clsx(
                    'mt-2 rounded-md px-3 py-2 text-xs',
                    paso.color === 'rojo' ? 'bg-red-50 text-red-800' : 'bg-slate-50 text-slate-600',
                  )}
                >
                  {paso.observaciones}
                </p>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
