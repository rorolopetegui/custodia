import { clsx } from 'clsx'
import { PencilLine, Undo2 } from 'lucide-react'
import { useState } from 'react'

import { Alerta, Boton, Seccion } from '@/components/ui'
import { Dialogo } from '@/components/ui/Dialogo'
import { ApiError } from '@/lib/api'
import { useRevertirModificacion } from '@/lib/consultas'
import { formatearCi, formatearFechaHora } from '@/lib/formato'
import type { CadenaDetalle, Modificacion, UsuarioResumen } from '@/lib/types'

const quien = (u: UsuarioResumen | null) =>
  u ? `${[u.grado, u.nombre, u.apellido].filter(Boolean).join(' ')} (CI ${formatearCi(u.ci)})` : '—'

/** Cambios hechos al registro de escena después de cerrado, del más reciente al más antiguo. */
export function HistorialModificaciones({ cadena }: { cadena: CadenaDetalle }) {
  const revertir = useRevertirModificacion(cadena.nro_referencia)
  const [aRevertir, setARevertir] = useState<Modificacion | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (cadena.modificaciones.length === 0) return null
  // Solo se puede revertir la última modificación vigente (las posteriores ya revertidas no cuentan).
  const revertible = cadena.modificaciones.findLast((m) => !m.revertida_en)

  const confirmar = async () => {
    if (!aRevertir) return
    setError(null)
    try {
      await revertir.mutateAsync(aRevertir.id)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error inesperado')
    } finally {
      setARevertir(null)
    }
  }

  return (
    <Seccion
      titulo="Historial de modificaciones"
      descripcion="Cambios al registro de escena después de cerrado. Se puede revertir el último vigente."
    >
      {error && (
        <div className="mb-4">
          <Alerta tipo="error" titulo="No se pudo revertir">
            {error}
          </Alerta>
        </div>
      )}
      <ol className="space-y-4">
        {[...cadena.modificaciones].reverse().map((m) => (
          <li
            key={m.id}
            className={clsx(
              'rounded-lg p-4 ring-1',
              m.revertida_en ? 'bg-slate-50 ring-slate-200' : 'bg-amber-50/40 ring-amber-200',
            )}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <PencilLine className="size-4 text-amber-700" aria-hidden />
                  {formatearFechaHora(m.ocurrido_en)} · {quien(m.usuario)}
                </p>
                <p className="mt-1 text-sm text-slate-700">
                  <span className="font-medium">Motivo:</span> {m.motivo}
                </p>
                {m.revertida_en && (
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-orange-800">
                    <Undo2 className="size-3.5" aria-hidden />
                    Revertida el {formatearFechaHora(m.revertida_en)} por {quien(m.revertida_por)}
                  </p>
                )}
              </div>
              {m === revertible && (
                <Boton
                  variante="secundario"
                  tamaño="sm"
                  icono={<Undo2 className="size-4" aria-hidden />}
                  onClick={() => setARevertir(m)}
                >
                  Revertir
                </Boton>
              )}
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500">
                  <tr>
                    <th scope="col" className="py-1 pr-3 font-medium">
                      Campo
                    </th>
                    <th scope="col" className="py-1 pr-3 font-medium">
                      Antes
                    </th>
                    <th scope="col" className="py-1 font-medium">
                      Después
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 align-top">
                  {m.cambios.map((c, i) => (
                    <tr key={i}>
                      <td className="py-1.5 pr-3 font-medium whitespace-nowrap text-slate-700">
                        {c.campo}
                      </td>
                      <td className="py-1.5 pr-3 whitespace-pre-line text-slate-500 line-through decoration-slate-300">
                        {c.antes ?? '—'}
                      </td>
                      <td className="py-1.5 whitespace-pre-line text-slate-900">
                        {c.despues ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </li>
        ))}
      </ol>

      <Dialogo
        abierto={aRevertir !== null}
        titulo="¿Revertir esta modificación?"
        textoConfirmar="Sí, revertir"
        variante="peligro"
        cargando={revertir.isPending}
        onConfirmar={() => void confirmar()}
        onCerrar={() => setARevertir(null)}
      >
        <p>
          El registro de escena vuelve a como estaba antes de este cambio. La reversión queda
          registrada con tu nombre y la modificación sigue visible en el historial.
        </p>
      </Dialogo>
    </Seccion>
  )
}
