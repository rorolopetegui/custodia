import { clsx } from 'clsx'
import {
  ArrowRightLeft,
  Check,
  ClipboardList,
  FlaskConical,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { Controller, useFieldArray, useForm, useWatch, type FieldPath } from 'react-hook-form'

import { CampoFirma } from '@/components/CampoFirma'
import { Alerta, Boton, Campo, Input, Select, Textarea, Vacio } from '@/components/ui'
import { ApiError } from '@/lib/api'
import { useRegistrarTraspaso } from '@/lib/consultas'
import { ahoraEnUruguay, GRADOS, LABORATORIO_OTRO, LABORATORIOS } from '@/lib/formato'
import type { CadenaDetalle, TipoTraspaso, TraspasoEntrada } from '@/lib/types'

interface FormularioTraspaso {
  tipo: TipoTraspaso
  laboratorio: string
  /** Destino escrito a mano cuando se elige "Otros (especifique)". */
  laboratorio_otro: string
  fecha: string
  hora: string
  entrega_grado: string
  entrega_nombre: string
  entrega_dependencia: string
  entrega_aclaracion: string
  entrega_firma: string | null
  recibe_grado: string
  recibe_nombre: string
  recibe_dependencia: string
  recibe_aclaracion: string
  recibe_firma: string | null
  aceptado: 'si' | 'no'
  observaciones: string
  /** Solo en la recepción en laboratorio: qué se deriva y qué estudio se pide. */
  indicios: { cantidad: number; descripcion: string; estudio: string }[]
}

/** Quien entrega es quien tiene hoy la evidencia: el último receptor que aceptó o el custodio de la escena. */
function valoresIniciales(cadena: CadenaDetalle): FormularioTraspaso {
  const ultimo = [...cadena.traspasos].reverse().find((t) => t.aceptado)
  const { fecha, hora } = ahoraEnUruguay()
  return {
    tipo: 'funcionarios',
    laboratorio: '',
    laboratorio_otro: '',
    fecha,
    hora,
    entrega_grado: (ultimo ? ultimo.recibe_grado : cadena.custodio_grado) ?? '',
    entrega_nombre: (ultimo ? ultimo.recibe_nombre : cadena.custodio_nombre) ?? '',
    entrega_dependencia: ultimo?.recibe_dependencia ?? '',
    entrega_aclaracion: '',
    entrega_firma: null,
    recibe_grado: '',
    recibe_nombre: '',
    recibe_dependencia: '',
    recibe_aclaracion: '',
    recibe_firma: null,
    aceptado: 'si',
    observaciones: '',
    indicios: [],
  }
}

const obligatorio = { required: 'Campo obligatorio' }
const firmaObligatoria = { validate: (v: string | null) => Boolean(v) || 'Falta la firma' }

interface TraspasoFormProps {
  cadena: CadenaDetalle
  onRegistrado: () => void
  onCancelar: () => void
}

export function TraspasoForm({ cadena, onRegistrado, onCancelar }: TraspasoFormProps) {
  const registrar = useRegistrarTraspaso(cadena.nro_referencia)
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [errorIndicios, setErrorIndicios] = useState<string | null>(null)
  const {
    register,
    control,
    handleSubmit,
    getValues,
    setError,
    formState: { errors },
  } = useForm<FormularioTraspaso>({ defaultValues: valoresIniciales(cadena) })
  const indicios = useFieldArray({ control, name: 'indicios' })
  const aceptado = useWatch({ control, name: 'aceptado' })
  const tipo = useWatch({ control, name: 'tipo' })
  const laboratorio = useWatch({ control, name: 'laboratorio' })
  const enLaboratorio = tipo === 'laboratorio'

  // Se revisa también cuando fallan otros campos, para mostrar todos los errores juntos.
  const faltanIndicios = () => {
    const falta = getValues('tipo') === 'laboratorio' && getValues('indicios').length === 0
    setErrorIndicios(falta ? 'Indicá qué indicios o evidencias se derivan al laboratorio' : null)
    return falta
  }

  const enviar = handleSubmit(async ({ aceptado, laboratorio_otro, ...resto }) => {
    setErrorGeneral(null)
    if (faltanIndicios()) return
    const laboratorio =
      resto.laboratorio === LABORATORIO_OTRO ? laboratorio_otro.trim() : resto.laboratorio
    // En una recepción en laboratorio, la dependencia del receptor es el laboratorio.
    const datos = {
      ...resto,
      laboratorio: resto.tipo === 'laboratorio' ? laboratorio : null,
      recibe_dependencia: resto.tipo === 'laboratorio' ? laboratorio : resto.recibe_dependencia,
      aceptado: aceptado === 'si',
      indicios:
        resto.tipo === 'laboratorio'
          ? resto.indicios.map((x) => ({ ...x, cantidad: Number(x.cantidad) }))
          : [],
    } as TraspasoEntrada
    try {
      await registrar.mutateAsync(datos)
      onRegistrado()
    } catch (error) {
      if (error instanceof ApiError) {
        error.errores.forEach(
          ({ campo, mensaje }) =>
            campo &&
            setError(campo as FieldPath<FormularioTraspaso>, { type: 'server', message: mensaje }),
        )
        setErrorGeneral(error.errores.find((e) => !e.campo)?.mensaje ?? error.message)
      } else {
        setErrorGeneral('Error inesperado')
      }
    }
  }, faltanIndicios)

  const bloquePersona = (lado: 'entrega' | 'recibe', titulo: string) => (
    <fieldset className="space-y-4 rounded-lg bg-slate-50/60 p-4 ring-1 ring-slate-200">
      <legend className="px-1 text-sm font-semibold text-slate-900">{titulo}</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Grado">
          {(a) => (
            <Select {...a} {...register(`${lado}_grado`)}>
              <option value="">Sin especificar</option>
              {GRADOS.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </Select>
          )}
        </Campo>
        <Campo etiqueta="Nombre y apellido" obligatorio error={errors[`${lado}_nombre`]?.message}>
          {(a) => <Input {...a} {...register(`${lado}_nombre`, obligatorio)} autoComplete="off" />}
        </Campo>
        {lado === 'recibe' && enLaboratorio ? (
          <>
            <Campo
              etiqueta="Laboratorio o departamento"
              obligatorio
              error={errors.laboratorio?.message}
            >
              {(a) => (
                <Select
                  {...a}
                  {...register('laboratorio', {
                    validate: (v, valores) =>
                      valores.tipo !== 'laboratorio' || v !== '' || 'Elegí el laboratorio',
                  })}
                >
                  <option value="">Elegir…</option>
                  {LABORATORIOS.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                  <option>{LABORATORIO_OTRO}</option>
                </Select>
              )}
            </Campo>
            {laboratorio === LABORATORIO_OTRO && (
              <Campo
                etiqueta="Especificá el destino"
                obligatorio
                error={errors.laboratorio_otro?.message}
              >
                {(a) => (
                  <Input
                    {...a}
                    {...register('laboratorio_otro', {
                      validate: (v, valores) =>
                        valores.tipo !== 'laboratorio' ||
                        valores.laboratorio !== LABORATORIO_OTRO ||
                        v.trim() !== '' ||
                        'Indicá a qué laboratorio o departamento se deriva',
                    })}
                    maxLength={120}
                    autoComplete="off"
                  />
                )}
              </Campo>
            )}
          </>
        ) : (
          <Campo etiqueta="Dependencia" obligatorio error={errors[`${lado}_dependencia`]?.message}>
            {(a) => (
              <Input
                {...a}
                {...register(`${lado}_dependencia`, {
                  validate: (v, valores) =>
                    (lado === 'recibe' && valores.tipo === 'laboratorio') ||
                    v.trim() !== '' ||
                    'Campo obligatorio',
                })}
              />
            )}
          </Campo>
        )}
        <Campo etiqueta="Aclaración de firma">
          {(a) => <Input {...a} {...register(`${lado}_aclaracion`)} autoComplete="off" />}
        </Campo>
      </div>
      <Controller
        control={control}
        name={`${lado}_firma`}
        rules={firmaObligatoria}
        render={({ field }) => (
          <CampoFirma
            etiqueta={lado === 'recibe' && enLaboratorio ? 'Firma de recepción *' : 'Firma *'}
            valor={field.value}
            onChange={field.onChange}
            error={errors[`${lado}_firma`]?.message}
          />
        )}
      />
    </fieldset>
  )

  return (
    <form onSubmit={enviar} noValidate className="space-y-5">
      {errorGeneral && (
        <Alerta tipo="error" titulo="No se pudo registrar el traspaso">
          {errorGeneral}
        </Alerta>
      )}

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-slate-700">Tipo de traspaso</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              { valor: 'funcionarios', texto: 'Entre funcionarios', icono: Users },
              { valor: 'laboratorio', texto: 'Recepción en laboratorio', icono: FlaskConical },
            ] as const
          ).map(({ valor, texto, icono: Icono }) => (
            <label
              key={valor}
              className={clsx(
                'flex cursor-pointer items-center gap-3 rounded-lg p-4 text-sm font-medium ring-1 transition-colors',
                tipo === valor
                  ? 'bg-brand-50 text-brand-800 ring-2 ring-brand-500'
                  : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50',
              )}
            >
              <input type="radio" value={valor} {...register('tipo')} className="sr-only" />
              <Icono className="size-5" aria-hidden />
              {texto}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Fecha" error={errors.fecha?.message}>
          {(a) => <Input {...a} type="date" {...register('fecha', obligatorio)} />}
        </Campo>
        <Campo etiqueta="Hora" error={errors.hora?.message}>
          {(a) => <Input {...a} type="time" {...register('hora', obligatorio)} />}
        </Campo>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {bloquePersona('entrega', 'Funcionario que entrega')}
        {bloquePersona(
          'recibe',
          enLaboratorio ? 'Funcionario receptor del laboratorio' : 'Funcionario receptor',
        )}
      </div>

      {enLaboratorio && (
        <fieldset className="space-y-4 rounded-lg bg-slate-50/60 p-4 ring-1 ring-slate-200">
          <legend className="px-1 text-sm font-semibold text-slate-900">
            Indicios y evidencias que se derivan *
          </legend>
          <p className="text-sm text-slate-500">
            Cantidad y descripción de cada indicio, y el estudio que se le pide al laboratorio.
          </p>
          <div className="flex flex-wrap gap-2">
            <Boton
              variante="secundario"
              tamaño="sm"
              icono={<Plus className="size-4" aria-hidden />}
              onClick={() => {
                setErrorIndicios(null)
                indicios.append({ cantidad: 1, descripcion: '', estudio: '' })
              }}
            >
              Agregar indicio
            </Boton>
            {cadena.evidencias.length > 0 && (
              <Boton
                variante="secundario"
                tamaño="sm"
                icono={<ClipboardList className="size-4" aria-hidden />}
                onClick={() => {
                  setErrorIndicios(null)
                  indicios.append(
                    cadena.evidencias.map((e) => ({
                      cantidad: e.cantidad,
                      descripcion: e.descripcion,
                      estudio: '',
                    })),
                  )
                }}
              >
                Copiar evidencias de la escena
              </Boton>
            )}
          </div>
          {errorIndicios && <p className="text-sm text-red-600">{errorIndicios}</p>}
          {indicios.fields.length === 0 ? (
            <Vacio icono={<FlaskConical className="size-6" />} titulo="Sin indicios">
              Agregá los indicios uno por uno o copiá las evidencias de la escena y ajustalas.
            </Vacio>
          ) : (
            <ol className="divide-y divide-slate-200">
              {indicios.fields.map((campo, i) => {
                const err = errors.indicios?.[i]
                return (
                  <li
                    key={campo.id}
                    className="grid gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[6rem_1fr_1fr_auto] sm:items-start"
                  >
                    <Campo etiqueta="Cantidad" error={err?.cantidad?.message}>
                      {(a) => (
                        <Input
                          {...a}
                          type="number"
                          min={1}
                          inputMode="numeric"
                          {...register(`indicios.${i}.cantidad`, {
                            valueAsNumber: true,
                            min: { value: 1, message: 'Mínimo 1' },
                            required: 'Campo obligatorio',
                          })}
                        />
                      )}
                    </Campo>
                    <Campo
                      etiqueta="Descripción del indicio"
                      obligatorio
                      error={err?.descripcion?.message}
                    >
                      {(a) => (
                        <Textarea
                          {...a}
                          rows={2}
                          {...register(`indicios.${i}.descripcion`, {
                            validate: (v) =>
                              v.trim() !== '' || 'Campo obligatorio (o quitá la fila)',
                          })}
                        />
                      )}
                    </Campo>
                    <Campo etiqueta="Estudio solicitado" error={err?.estudio?.message}>
                      {(a) => (
                        <Textarea
                          {...a}
                          rows={2}
                          placeholder="Ej.: búsqueda de huellas, perfil genético, pericia balística…"
                          {...register(`indicios.${i}.estudio`)}
                        />
                      )}
                    </Campo>
                    <Boton
                      variante="fantasma"
                      tamaño="sm"
                      className="sm:mt-7"
                      icono={<Trash2 className="size-4" aria-hidden />}
                      onClick={() => indicios.remove(i)}
                      aria-label={`Quitar indicio ${i + 1}`}
                    >
                      <span className="sm:sr-only">Quitar</span>
                    </Boton>
                  </li>
                )
              })}
            </ol>
          )}
        </fieldset>
      )}

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-slate-700">
          ¿El receptor acepta la evidencia?
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              { valor: 'si', texto: 'Acepta y se hace cargo', icono: Check, color: 'emerald' },
              { valor: 'no', texto: 'Rechaza la evidencia', icono: X, color: 'red' },
            ] as const
          ).map(({ valor, texto, icono: Icono, color }) => (
            <label
              key={valor}
              className={clsx(
                'flex cursor-pointer items-center gap-3 rounded-lg p-4 text-sm font-medium ring-1 transition-colors',
                aceptado === valor
                  ? color === 'emerald'
                    ? 'bg-emerald-50 text-emerald-800 ring-2 ring-emerald-500'
                    : 'bg-red-50 text-red-800 ring-2 ring-red-500'
                  : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50',
              )}
            >
              <input type="radio" value={valor} {...register('aceptado')} className="sr-only" />
              <Icono className="size-5" aria-hidden />
              {texto}
            </label>
          ))}
        </div>
      </fieldset>

      <Campo
        etiqueta="Observaciones"
        obligatorio={aceptado === 'no'}
        ayuda={aceptado === 'no' ? 'Indicá el motivo del rechazo.' : undefined}
        error={errors.observaciones?.message}
      >
        {(a) => (
          <Textarea
            {...a}
            {...register('observaciones', {
              validate: (v, valores) =>
                valores.aceptado === 'si' || v.trim() !== '' || 'Indicá el motivo del rechazo',
            })}
          />
        )}
      </Campo>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Boton variante="secundario" onClick={onCancelar} disabled={registrar.isPending}>
          Cancelar
        </Boton>
        <Boton
          type="submit"
          variante={aceptado === 'si' ? 'primario' : 'peligro'}
          cargando={registrar.isPending}
          icono={<ArrowRightLeft className="size-4" aria-hidden />}
        >
          {aceptado === 'si' ? 'Registrar traspaso' : 'Registrar rechazo'}
        </Boton>
      </div>
    </form>
  )
}
