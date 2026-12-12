import { ArrowRightLeft, CheckCircle2, FileDown, PencilLine, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Alerta, Boton, Dato, Seccion } from '@/components/ui'
import { generarPdf } from '@/features/pdf/generarPdf'
import {
  etiquetaRol,
  etiquetaRolPersona,
  formatearFecha,
  formatearHora,
  nombreCompleto,
} from '@/lib/formato'
import type { CadenaDetalle } from '@/lib/types'

import { CadenaEditor } from './CadenaEditor'
import { EncabezadoCadena } from './EncabezadoCadena'
import { HistorialModificaciones } from './HistorialModificaciones'
import { LineaCustodia } from './LineaCustodia'
import { TraspasoForm } from './TraspasoForm'

function Firma({ src, alt }: { src: string | null; alt: string }) {
  return src ? (
    <img src={src} alt={alt} className="h-12 w-auto max-w-40 rounded bg-white object-contain" />
  ) : (
    <span className="text-xs text-slate-400">Sin firma</span>
  )
}

export function CadenaCerrada({ cadena }: { cadena: CadenaDetalle }) {
  const [registrando, setRegistrando] = useState(false)
  const [registrado, setRegistrado] = useState(false)
  const [generando, setGenerando] = useState(false)
  const [modificando, setModificando] = useState(false)
  const [modificada, setModificada] = useState(false)
  const formularioRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (registrando) formularioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [registrando])

  const descargarPdf = async () => {
    setGenerando(true)
    try {
      await generarPdf(cadena)
    } finally {
      setGenerando(false)
    }
  }

  if (modificando) {
    return (
      <CadenaEditor
        cadena={cadena}
        modificacion={{
          onCancelar: () => setModificando(false),
          onGuardada: () => {
            setModificando(false)
            setModificada(true)
            window.scrollTo({ top: 0, behavior: 'smooth' })
          },
        }}
      />
    )
  }

  return (
    <div className="space-y-6">
      <EncabezadoCadena
        cadena={cadena}
        acciones={
          <>
            <Boton
              variante="secundario"
              icono={<PencilLine className="size-4" aria-hidden />}
              onClick={() => {
                setModificada(false)
                setModificando(true)
              }}
            >
              Modificar registro
            </Boton>
            <Boton
              variante="secundario"
              icono={<FileDown className="size-4" aria-hidden />}
              onClick={() => void descargarPdf()}
              cargando={generando}
            >
              Descargar PDF
            </Boton>
          </>
        }
      />

      {modificada && (
        <Alerta tipo="exito">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="size-4" aria-hidden /> Modificación guardada. Quedó registrada
            en el historial de modificaciones.
          </span>
        </Alerta>
      )}

      {registrando && (
        <div ref={formularioRef} className="scroll-mt-6">
          <Seccion
            titulo="Registrar traspaso"
            descripcion="Queda registrado de forma permanente: no se puede editar ni borrar después."
          >
            <TraspasoForm
              cadena={cadena}
              onCancelar={() => setRegistrando(false)}
              onRegistrado={() => {
                setRegistrando(false)
                setRegistrado(true)
              }}
            />
          </Seccion>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-6">
          <Seccion titulo="Datos del hecho">
            <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <Dato etiqueta="Nº SGSP" mono>
                {cadena.nro_sgsp}
              </Dato>
              <Dato etiqueta="Nº de caso">{cadena.nro_caso}</Dato>
              <Dato etiqueta="Fecha y hora">
                {formatearFecha(cadena.fecha)} {formatearHora(cadena.hora)}
              </Dato>
              <Dato etiqueta="Unidad solicitante">{cadena.unidad_solicitante}</Dato>
              <div className="sm:col-span-2">
                <Dato etiqueta="Dirección">{cadena.direccion}</Dato>
              </div>
            </dl>
          </Seccion>

          <Seccion titulo="Personas vinculadas al hecho">
            {cadena.personas.length === 0 ? (
              <p className="text-sm text-slate-500">No se registraron personas vinculadas.</p>
            ) : (
              <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {cadena.personas.map((p, i) => (
                  <Dato key={i} etiqueta={etiquetaRolPersona(p.rol)}>
                    {p.nombre}
                    {p.ci && <span className="block font-mono text-slate-500">CI {p.ci}</span>}
                  </Dato>
                ))}
              </dl>
            )}
          </Seccion>

          <Seccion titulo="Participantes en la escena">
            {cadena.participantes.length === 0 ? (
              <p className="text-sm text-slate-500">No se registraron participantes.</p>
            ) : (
              <div className="-mx-5 -my-5 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-medium tracking-wide text-slate-500 uppercase">
                    <tr>
                      <th scope="col" className="px-5 py-3">
                        Rol
                      </th>
                      <th scope="col" className="px-5 py-3">
                        Nombre
                      </th>
                      <th scope="col" className="px-5 py-3">
                        Cédula
                      </th>
                      <th scope="col" className="px-5 py-3">
                        Firma
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cadena.participantes.map((p, i) => (
                      <tr key={i}>
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {etiquetaRol(p.rol)}
                        </td>
                        <td className="px-5 py-3 text-slate-700">
                          {nombreCompleto(p.grado, p.nombre)}
                        </td>
                        <td className="px-5 py-3 font-mono text-slate-700">{p.ci}</td>
                        <td className="px-5 py-2">
                          <Firma src={p.firma} alt={`Firma de ${p.nombre ?? ''}`} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Seccion>

          <Seccion
            titulo="Evidencias físicas o indicios colectados"
            descripcion={`${cadena.cantidad_evidencias} elemento(s) en ${cadena.evidencias.length} registro(s)`}
          >
            <ol className="divide-y divide-slate-100">
              {cadena.evidencias.map((e, i) => (
                <li key={i} className="flex gap-4 py-3 first:pt-0 last:pb-0">
                  <span className="grid h-7 min-w-7 place-items-center rounded-md bg-brand-50 px-1.5 text-sm font-semibold text-brand-700">
                    {e.cantidad}
                  </span>
                  <p className="text-sm whitespace-pre-line text-slate-700">{e.descripcion}</p>
                </li>
              ))}
            </ol>
          </Seccion>

          {cadena.observaciones && (
            <Seccion titulo="Observaciones">
              <p className="text-sm whitespace-pre-line text-slate-700">{cadena.observaciones}</p>
            </Seccion>
          )}

          <Seccion titulo="Funcionario de custodia de la escena">
            <dl className="grid items-end gap-5 sm:grid-cols-4">
              <Dato etiqueta="Nombre">
                {nombreCompleto(cadena.custodio_grado, cadena.custodio_nombre)}
              </Dato>
              <Dato etiqueta="Cédula" mono>
                {cadena.custodio_ci}
              </Dato>
              <Dato etiqueta="Aclaración">{cadena.custodio_aclaracion}</Dato>
              <Dato etiqueta="Firma">
                <Firma src={cadena.custodio_firma} alt="Firma del custodio" />
              </Dato>
            </dl>
          </Seccion>

          <HistorialModificaciones cadena={cadena} />
        </div>

        <aside className="space-y-6 lg:sticky lg:top-6 lg:self-start">
          <div className="rounded-xl bg-brand-900 p-5 text-white shadow-sm">
            <p className="flex items-center gap-2 text-xs font-medium tracking-wide text-brand-200 uppercase">
              <ShieldCheck className="size-4" aria-hidden /> Custodio actual
            </p>
            <p className="mt-2 text-xl font-semibold">{cadena.custodio_actual ?? '—'}</p>
            <p className="mt-1 text-sm text-brand-200">
              {cadena.traspasos.length} traspaso(s) · {cadena.paginas_continuidad} hoja(s) de
              continuidad
            </p>
          </div>

          <Seccion
            titulo="Continuidad"
            acciones={
              !registrando && (
                <Boton
                  tamaño="sm"
                  icono={<ArrowRightLeft className="size-4" aria-hidden />}
                  onClick={() => {
                    setRegistrado(false)
                    setRegistrando(true)
                  }}
                >
                  Registrar traspaso
                </Boton>
              )
            }
          >
            {registrado && (
              <div className="mb-4">
                <Alerta tipo="exito">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="size-4" aria-hidden /> Traspaso registrado.
                  </span>
                </Alerta>
              </div>
            )}
            <LineaCustodia cadena={cadena} />
          </Seccion>
        </aside>
      </div>
    </div>
  )
}
