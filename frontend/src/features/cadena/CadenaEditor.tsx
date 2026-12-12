import { CheckCircle2, Lock, Package, Plus, Save, Trash2, UserPlus, Users, X } from 'lucide-react'
import { useEffect, useState, type BaseSyntheticEvent } from 'react'
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type FieldPath,
  type UseFormSetError,
} from 'react-hook-form'
import { useBlocker } from 'react-router-dom'

import { CampoFirma } from '@/components/CampoFirma'
import {
  Alerta,
  Boton,
  Campo,
  Dato,
  Input,
  Seccion,
  Select,
  Textarea,
  Vacio,
} from '@/components/ui'
import { Dialogo } from '@/components/ui/Dialogo'
import { ApiError } from '@/lib/api'
import { useCerrarCadena, useGuardarBorrador, useModificarCadena } from '@/lib/consultas'
import {
  etiquetaRol,
  etiquetaRolPersona,
  formatearHora,
  GRADOS,
  nombreCompleto,
  ROLES,
  ROLES_PERSONA,
} from '@/lib/formato'
import type { CadenaBorrador, CadenaDetalle, ErrorCampo, RolEscena, RolPersona } from '@/lib/types'

import { EncabezadoCadena } from './EncabezadoCadena'

interface FormularioCadena {
  nro_caso: string
  nro_sgsp: string
  fecha: string
  hora: string
  unidad_solicitante: string
  direccion: string
  observaciones: string
  custodio_aclaracion: string
  participantes: {
    rol: RolEscena
    grado: string
    nombre: string
    ci: string
    firma: string | null
  }[]
  personas: { rol: RolPersona; nombre: string; ci: string }[]
  evidencias: { cantidad: number; descripcion: string }[]
}

const PATRON_CI = { value: /^[\d.\-\s]{6,11}$/, message: 'Cédula inválida (6 a 8 dígitos)' }

const participanteVacio = (rol: RolEscena) => ({ rol, grado: '', nombre: '', ci: '', firma: null })

/** Todas las tareas son obligatorias: cada una arranca con su fila, aunque esté vacía. */
function participantesConTodasLasTareas(participantes: CadenaDetalle['participantes']) {
  const cargados = participantes.map((p) => ({
    rol: p.rol,
    grado: p.grado ?? '',
    nombre: p.nombre ?? '',
    ci: p.ci ?? '',
    firma: p.firma,
  }))
  const faltantes = ROLES.filter((r) => !cargados.some((p) => p.rol === r.valor)).map((r) =>
    participanteVacio(r.valor),
  )
  const orden = (rol: RolEscena) => ROLES.findIndex((r) => r.valor === rol)
  return [...cargados, ...faltantes].sort((a, b) => orden(a.rol) - orden(b.rol))
}

function aFormulario(c: CadenaDetalle): FormularioCadena {
  return {
    nro_caso: c.nro_caso ?? '',
    nro_sgsp: c.nro_sgsp ?? '',
    fecha: c.fecha,
    hora: formatearHora(c.hora),
    unidad_solicitante: c.unidad_solicitante ?? '',
    direccion: c.direccion ?? '',
    observaciones: c.observaciones ?? '',
    custodio_aclaracion: c.custodio_aclaracion ?? '',
    participantes: participantesConTodasLasTareas(c.participantes),
    personas: c.personas.map((p) => ({ rol: p.rol, nombre: p.nombre ?? '', ci: p.ci ?? '' })),
    evidencias: c.evidencias.map((e) => ({ cantidad: e.cantidad, descripcion: e.descripcion })),
  }
}

// El backend recorta los textos y convierte los vacíos en null.
const aBorrador = (f: FormularioCadena): CadenaBorrador => ({
  ...f,
  evidencias: f.evidencias.map((e) => ({ ...e, cantidad: Number(e.cantidad) })),
})

function aplicarErrores(errores: ErrorCampo[], setError: UseFormSetError<FormularioCadena>) {
  for (const { campo, mensaje } of errores) {
    if (campo) setError(campo as FieldPath<FormularioCadena>, { type: 'server', message: mensaje })
  }
}

interface CadenaEditorProps {
  cadena: CadenaDetalle
  /** Si viene, se edita un registro ya cerrado: cada guardado queda como modificación con motivo. */
  modificacion?: { onCancelar: () => void; onGuardada: () => void }
}

export function CadenaEditor({ cadena, modificacion }: CadenaEditorProps) {
  const guardar = useGuardarBorrador(cadena.nro_referencia)
  const cerrar = useCerrarCadena(cadena.nro_referencia)
  const modificar = useModificarCadena(cadena.nro_referencia)
  const [confirmarCierre, setConfirmarCierre] = useState(false)
  const [pedirMotivo, setPedirMotivo] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [errorMotivo, setErrorMotivo] = useState<string | null>(null)
  const [erroresServidor, setErroresServidor] = useState<{
    titulo: string
    errores: ErrorCampo[]
  } | null>(null)
  const [guardadoOk, setGuardadoOk] = useState(false)

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    clearErrors,
    formState: { errors, isDirty },
  } = useForm<FormularioCadena>({ defaultValues: aFormulario(cadena) })

  const participantes = useFieldArray({ control, name: 'participantes' })
  const personas = useFieldArray({ control, name: 'personas' })
  const evidencias = useFieldArray({ control, name: 'evidencias' })
  // El funcionario de custodia es quien hizo la preservación: la primera fila con datos, si hay varias.
  const preservacion = useWatch({ control, name: 'participantes' }).filter(
    (p) => p.rol === 'preservacion',
  )
  const custodio = preservacion.find((p) => p.nombre || p.ci || p.firma) ?? preservacion[0]

  const ocupado = guardar.isPending || cerrar.isPending || modificar.isPending

  // Avisa antes de salir con cambios sin guardar (navegación interna y cierre de pestaña).
  const bloqueo = useBlocker(isDirty && !ocupado)
  useEffect(() => {
    if (!isDirty) return
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [isDirty])

  useEffect(() => {
    if (!guardadoOk) return
    const id = window.setTimeout(() => setGuardadoOk(false), 3000)
    return () => window.clearTimeout(id)
  }, [guardadoOk])

  const manejarError = (titulo: string, error: unknown) => {
    if (error instanceof ApiError) {
      aplicarErrores(error.errores, setError)
      setErroresServidor({
        titulo,
        errores: error.errores.length ? error.errores : [{ campo: '', mensaje: error.message }],
      })
    } else {
      setErroresServidor({ titulo, errores: [{ campo: '', mensaje: 'Error inesperado' }] })
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const guardarBorrador = async (valores: FormularioCadena) => {
    clearErrors()
    setErroresServidor(null)
    try {
      const actualizada = await guardar.mutateAsync(aBorrador(valores))
      reset(aFormulario(actualizada))
      setGuardadoOk(true)
      return true
    } catch (error) {
      manejarError('No se pudo guardar el borrador', error)
      return false
    }
  }

  // Los errores que marcó el servidor no se re-validan solos: se limpian antes de cada envío
  // para que no bloqueen un nuevo intento cuando el usuario ya los corrigió.
  const enviarConErroresLimpios =
    (enviar: (e?: BaseSyntheticEvent) => Promise<unknown>) => (e?: BaseSyntheticEvent) => {
      clearErrors()
      return enviar(e)
    }

  const cerrarRegistro = handleSubmit(
    async (valores) => {
      if (isDirty && !(await guardarBorrador(valores))) {
        setConfirmarCierre(false)
        return
      }
      try {
        await cerrar.mutateAsync()
      } catch (error) {
        setConfirmarCierre(false)
        manejarError('Todavía no se puede cerrar el registro', error)
      }
    },
    () => setConfirmarCierre(false),
  )

  const guardarModificacion = handleSubmit(
    async (valores) => {
      if (!motivo.trim()) {
        setErrorMotivo('Indicá el motivo de la modificación')
        return
      }
      setErroresServidor(null)
      try {
        await modificar.mutateAsync({ ...aBorrador(valores), motivo })
        reset(valores)
        modificacion?.onGuardada()
      } catch (error) {
        setPedirMotivo(false)
        manejarError('No se pudo guardar la modificación', error)
      }
    },
    () => setPedirMotivo(false),
  )

  // Una persona más para la tarea: se inserta después de la última fila de ese rol.
  const agregarParticipante = (rol: RolEscena) => {
    const ultimo = participantes.fields.findLastIndex((p) => p.rol === rol)
    participantes.insert(
      ultimo === -1 ? participantes.fields.length : ultimo + 1,
      participanteVacio(rol),
    )
  }
  const cantidadDelRol = (rol: RolEscena) =>
    participantes.fields.filter((p) => p.rol === rol).length

  return (
    <form
      onSubmit={
        modificacion
          ? (e) => {
              e.preventDefault()
              setErrorMotivo(null)
              setPedirMotivo(true)
            }
          : enviarConErroresLimpios(handleSubmit(guardarBorrador))
      }
      noValidate
      className="space-y-6 pb-24"
    >
      <EncabezadoCadena cadena={cadena} />

      {modificacion ? (
        <Alerta tipo="aviso" titulo="Modificando un registro cerrado">
          Al guardar se te pide el motivo, y queda registrado quién hizo el cambio, qué cambió y por
          qué. Desde el historial de modificaciones se puede revertir. Los campos con{' '}
          <span className="text-red-500">*</span> siguen siendo obligatorios.
        </Alerta>
      ) : (
        <Alerta tipo="info" titulo="Registro en borrador">
          Podés guardar y volver más tarde. Al <strong>cerrar el registro</strong>, los datos de la
          escena quedan bloqueados y se habilita la continuidad (traspasos). Los campos con{' '}
          <span className="text-red-500">*</span> son obligatorios para cerrar.
        </Alerta>
      )}

      {erroresServidor && (
        <Alerta tipo="error" titulo={erroresServidor.titulo}>
          <ul className="list-disc space-y-0.5 pl-5">
            {erroresServidor.errores.map((e, i) => (
              <li key={i}>{e.mensaje}</li>
            ))}
          </ul>
        </Alerta>
      )}

      <Seccion titulo="Datos del hecho" descripcion="Encabezado del formulario.">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Campo etiqueta="Nº de caso" obligatorio error={errors.nro_caso?.message}>
            {(a) => <Input {...a} {...register('nro_caso')} autoComplete="off" />}
          </Campo>
          <Campo
            etiqueta="Nº SGSP"
            obligatorio
            error={errors.nro_sgsp?.message}
            ayuda="8 dígitos. Lo da el policía de la calle; se puede cargar después."
          >
            {(a) => (
              <Input
                {...a}
                {...register('nro_sgsp', {
                  pattern: {
                    value: /^\s*(\d{8})?\s*$/,
                    message: 'Deben ser exactamente 8 dígitos',
                  },
                })}
                inputMode="numeric"
                maxLength={8}
                autoComplete="off"
                className="font-mono"
              />
            )}
          </Campo>
          <Campo etiqueta="Fecha" error={errors.fecha?.message}>
            {(a) => (
              <Input {...a} type="date" {...register('fecha', { required: 'Campo obligatorio' })} />
            )}
          </Campo>
          <Campo etiqueta="Hora" error={errors.hora?.message}>
            {(a) => (
              <Input {...a} type="time" {...register('hora', { required: 'Campo obligatorio' })} />
            )}
          </Campo>
          <Campo
            etiqueta="Unidad solicitante"
            ayuda="Ej.: URPM"
            error={errors.unidad_solicitante?.message}
          >
            {(a) => <Input {...a} {...register('unidad_solicitante')} />}
          </Campo>
          <Campo
            etiqueta="Dirección del hecho"
            obligatorio
            className="sm:col-span-1 lg:col-span-3"
            error={errors.direccion?.message}
          >
            {(a) => <Input {...a} {...register('direccion')} autoComplete="off" />}
          </Campo>
        </div>
      </Seccion>

      <Seccion
        titulo="Personas vinculadas al hecho"
        descripcion="Víctima, indagado, testigo del evento o denunciante, con nombre completo y cédula. Dejar vacío si no hay."
      >
        <div className="mb-5 flex flex-wrap gap-2">
          {ROLES_PERSONA.map((r) => (
            <Boton
              key={r.valor}
              variante="secundario"
              tamaño="sm"
              icono={<UserPlus className="size-3.5" aria-hidden />}
              onClick={() => personas.append({ rol: r.valor, nombre: '', ci: '' })}
            >
              {r.etiqueta}
            </Boton>
          ))}
        </div>
        {personas.fields.length === 0 ? (
          <Vacio icono={<Users className="size-6" />} titulo="Sin personas vinculadas">
            Agregá a cada persona con los botones de arriba, según su rol en el hecho.
          </Vacio>
        ) : (
          <ol className="divide-y divide-slate-100">
            {personas.fields.map((campo, i) => {
              const err = errors.personas?.[i]
              return (
                <li
                  key={campo.id}
                  className="grid gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[9rem_1fr_12rem_auto] sm:items-start"
                >
                  <p className="text-sm font-semibold text-slate-900 sm:pt-8">
                    {etiquetaRolPersona(campo.rol as RolPersona)}
                  </p>
                  <Campo etiqueta="Nombre completo" obligatorio error={err?.nombre?.message}>
                    {(a) => (
                      <Input {...a} {...register(`personas.${i}.nombre`)} autoComplete="off" />
                    )}
                  </Campo>
                  <Campo etiqueta="Cédula" obligatorio error={err?.ci?.message}>
                    {(a) => (
                      <Input
                        {...a}
                        {...register(`personas.${i}.ci`, { pattern: PATRON_CI })}
                        inputMode="numeric"
                        autoComplete="off"
                      />
                    )}
                  </Campo>
                  <Boton
                    variante="fantasma"
                    tamaño="sm"
                    className="sm:mt-7"
                    icono={<Trash2 className="size-4" aria-hidden />}
                    onClick={() => personas.remove(i)}
                    aria-label={`Quitar ${etiquetaRolPersona(campo.rol as RolPersona)}`}
                  >
                    <span className="sm:sr-only">Quitar</span>
                  </Boton>
                </li>
              )
            })}
          </ol>
        )}
      </Seccion>

      <Seccion
        titulo="Participantes en la escena"
        descripcion="Quién hizo cada tarea. Todas son obligatorias. Si más de una persona hizo la misma tarea, sumala con los botones."
      >
        {errors.participantes?.message && (
          <p className="mb-3 text-sm text-red-600">{errors.participantes.message}</p>
        )}
        <div className="mb-5 flex flex-wrap gap-2">
          {ROLES.map((r) => (
            <Boton
              key={r.valor}
              variante="secundario"
              tamaño="sm"
              icono={<UserPlus className="size-3.5" aria-hidden />}
              onClick={() => agregarParticipante(r.valor)}
              title={r.ayuda}
            >
              {r.etiqueta}
            </Boton>
          ))}
        </div>

        <ol className="space-y-4">
          {participantes.fields.map((campo, i) => {
            const err = errors.participantes?.[i]
            return (
              <li key={campo.id} className="rounded-lg bg-slate-50/60 p-4 ring-1 ring-slate-200">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-900">
                    {etiquetaRol(campo.rol)} <span className="text-red-500">*</span>
                    {campo.rol === 'preservacion' && (
                      <span className="ml-2 font-normal text-slate-500">
                        Es el funcionario de custodia de la escena
                      </span>
                    )}
                  </p>
                  {cantidadDelRol(campo.rol) > 1 && (
                    <Boton
                      variante="fantasma"
                      tamaño="sm"
                      icono={<Trash2 className="size-4" aria-hidden />}
                      onClick={() => participantes.remove(i)}
                    >
                      Quitar
                    </Boton>
                  )}
                </div>
                <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Campo etiqueta="Grado" className="sm:col-span-2">
                      {(a) => (
                        <Select {...a} {...register(`participantes.${i}.grado`)}>
                          <option value="">Sin especificar</option>
                          {GRADOS.map((g) => (
                            <option key={g}>{g}</option>
                          ))}
                        </Select>
                      )}
                    </Campo>
                    <Campo etiqueta="Nombre y apellido" obligatorio error={err?.nombre?.message}>
                      {(a) => (
                        <Input
                          {...a}
                          {...register(`participantes.${i}.nombre`)}
                          autoComplete="off"
                        />
                      )}
                    </Campo>
                    <Campo etiqueta="Cédula" obligatorio error={err?.ci?.message}>
                      {(a) => (
                        <Input
                          {...a}
                          {...register(`participantes.${i}.ci`, { pattern: PATRON_CI })}
                          inputMode="numeric"
                          autoComplete="off"
                        />
                      )}
                    </Campo>
                  </div>
                  <Controller
                    control={control}
                    name={`participantes.${i}.firma`}
                    render={({ field }) => (
                      <CampoFirma
                        etiqueta="Firma *"
                        valor={field.value}
                        onChange={field.onChange}
                        error={err?.firma?.message}
                      />
                    )}
                  />
                </div>
              </li>
            )
          })}
        </ol>
      </Seccion>

      <Seccion
        titulo="Evidencias físicas o indicios colectados"
        descripcion="Describir de lo general a lo particular, con detalle. Indicar si el objeto está dañado y su etiqueta."
        acciones={
          <Boton
            variante="secundario"
            tamaño="sm"
            icono={<Plus className="size-4" aria-hidden />}
            onClick={() => evidencias.append({ cantidad: 1, descripcion: '' })}
          >
            Agregar evidencia
          </Boton>
        }
      >
        {errors.evidencias?.message && (
          <p className="mb-3 text-sm text-red-600">{errors.evidencias.message}</p>
        )}
        {evidencias.fields.length === 0 ? (
          <Vacio icono={<Package className="size-6" />} titulo="Sin evidencias">
            Agregá al menos una evidencia antes de cerrar el registro.
          </Vacio>
        ) : (
          <ol className="divide-y divide-slate-100">
            {evidencias.fields.map((campo, i) => {
              const err = errors.evidencias?.[i]
              return (
                <li
                  key={campo.id}
                  className="grid gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[2.5rem_6rem_1fr_auto] sm:items-start"
                >
                  <span className="hidden pt-8 text-sm font-medium text-slate-400 sm:block">
                    #{i + 1}
                  </span>
                  <Campo etiqueta="Cantidad" error={err?.cantidad?.message}>
                    {(a) => (
                      <Input
                        {...a}
                        type="number"
                        min={1}
                        inputMode="numeric"
                        {...register(`evidencias.${i}.cantidad`, {
                          valueAsNumber: true,
                          min: { value: 1, message: 'Mínimo 1' },
                          required: 'Campo obligatorio',
                        })}
                      />
                    )}
                  </Campo>
                  <Campo etiqueta="Descripción" error={err?.descripcion?.message}>
                    {(a) => (
                      <Textarea
                        {...a}
                        rows={2}
                        placeholder="Ej.: Arma blanca tipo cuchillo, mango de madera, hoja de 15 cm con manchas pardo rojizas. Etiqueta E-01."
                        {...register(`evidencias.${i}.descripcion`, {
                          validate: (v) => v.trim() !== '' || 'Campo obligatorio (o quitá la fila)',
                        })}
                      />
                    )}
                  </Campo>
                  <Boton
                    variante="fantasma"
                    tamaño="sm"
                    className="sm:mt-7"
                    icono={<Trash2 className="size-4" aria-hidden />}
                    onClick={() => evidencias.remove(i)}
                    aria-label={`Quitar evidencia ${i + 1}`}
                  >
                    <span className="sm:sr-only">Quitar</span>
                  </Boton>
                </li>
              )
            })}
          </ol>
        )}
      </Seccion>

      <Seccion
        titulo="Observaciones"
        descripcion="Información necesaria que no tiene otro lugar en el formulario."
      >
        <Textarea rows={4} aria-label="Observaciones" {...register('observaciones')} />
      </Seccion>

      <Seccion
        titulo="Funcionario de custodia de la escena"
        descripcion="Es el funcionario que hizo la preservación: sus datos y su firma se toman de esa fila en Participantes en la escena."
      >
        <dl className="grid items-end gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Dato etiqueta="Nombre">{nombreCompleto(custodio?.grado, custodio?.nombre)}</Dato>
          <Dato etiqueta="Cédula" mono>
            {custodio?.ci}
          </Dato>
          <Campo etiqueta="Aclaración de firma">
            {(a) => <Input {...a} {...register('custodio_aclaracion')} autoComplete="off" />}
          </Campo>
          <Dato etiqueta="Firma">
            {custodio?.firma && (
              <img
                src={custodio.firma}
                alt="Firma del funcionario de custodia"
                className="h-12 w-auto max-w-40 rounded bg-white object-contain"
              />
            )}
          </Dato>
        </dl>
      </Seccion>

      {/* Barra de acciones fija: siempre a mano en tablet */}
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <p className="text-sm text-slate-500" aria-live="polite">
            {modificacion ? (
              isDirty ? (
                <span className="font-medium text-amber-700">Cambios sin guardar</span>
              ) : (
                'Sin cambios todavía'
              )
            ) : guardadoOk ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                <CheckCircle2 className="size-4" aria-hidden /> Borrador guardado
              </span>
            ) : isDirty ? (
              <span className="font-medium text-amber-700">Cambios sin guardar</span>
            ) : (
              'Sin cambios pendientes'
            )}
          </p>
          {modificacion ? (
            <div className="flex gap-2">
              <Boton
                variante="secundario"
                icono={<X className="size-4" aria-hidden />}
                onClick={modificacion.onCancelar}
                disabled={ocupado}
              >
                Cancelar
              </Boton>
              <Boton
                type="submit"
                icono={<Save className="size-4" aria-hidden />}
                disabled={ocupado || !isDirty}
              >
                <span className="hidden sm:inline">Guardar modificación</span>
                <span className="sm:hidden">Guardar</span>
              </Boton>
            </div>
          ) : (
            <div className="flex gap-2">
              <Boton
                type="submit"
                variante="secundario"
                icono={<Save className="size-4" aria-hidden />}
                cargando={guardar.isPending && !confirmarCierre}
                disabled={ocupado}
              >
                <span className="hidden sm:inline">Guardar borrador</span>
                <span className="sm:hidden">Guardar</span>
              </Boton>
              <Boton
                variante="exito"
                icono={<Lock className="size-4" aria-hidden />}
                onClick={() => setConfirmarCierre(true)}
                disabled={ocupado}
              >
                Cerrar registro
              </Boton>
            </div>
          )}
        </div>
      </div>

      <Dialogo
        abierto={pedirMotivo}
        titulo="¿Por qué se modifica el registro?"
        textoConfirmar="Guardar modificación"
        cargando={modificar.isPending}
        onConfirmar={() => void enviarConErroresLimpios(guardarModificacion)()}
        onCerrar={() => setPedirMotivo(false)}
      >
        <p className="mb-3">
          Queda registrado con tu nombre, junto con los cambios. Se puede revertir desde el
          historial.
        </p>
        <Campo etiqueta="Motivo" obligatorio error={errorMotivo ?? undefined}>
          {(a) => (
            <Textarea
              {...a}
              rows={3}
              value={motivo}
              maxLength={2000}
              placeholder="Ej.: se corrige la cédula del fotógrafo, estaba mal transcripta."
              onChange={(e) => {
                setMotivo(e.target.value)
                setErrorMotivo(null)
              }}
            />
          )}
        </Campo>
      </Dialogo>

      <Dialogo
        abierto={confirmarCierre}
        titulo="¿Cerrar el registro de escena?"
        textoConfirmar="Sí, cerrar registro"
        variante="exito"
        cargando={ocupado}
        onConfirmar={() => void enviarConErroresLimpios(cerrarRegistro)()}
        onCerrar={() => setConfirmarCierre(false)}
      >
        <p>
          Se guardarán los cambios pendientes y los datos de la escena, los participantes y las
          evidencias <strong>no se podrán modificar más</strong>. Después solo se podrán registrar
          traspasos.
        </p>
      </Dialogo>

      <Dialogo
        abierto={bloqueo.state === 'blocked'}
        titulo="Hay cambios sin guardar"
        textoConfirmar="Salir sin guardar"
        variante="peligro"
        onConfirmar={() => bloqueo.proceed?.()}
        onCerrar={() => bloqueo.reset?.()}
      >
        <p>Si salís ahora, se pierden los cambios que no guardaste.</p>
      </Dialogo>
    </form>
  )
}
