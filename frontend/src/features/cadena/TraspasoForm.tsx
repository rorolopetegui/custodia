import { clsx } from 'clsx'
import { ArrowRightLeft, Check, X } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm, useWatch, type FieldPath } from 'react-hook-form'

import { CampoFirma } from '@/components/CampoFirma'
import { Alerta, Boton, Campo, Input, Select, Textarea } from '@/components/ui'
import { ApiError } from '@/lib/api'
import { useRegistrarTraspaso } from '@/lib/consultas'
import { ahoraEnUruguay, GRADOS } from '@/lib/formato'
import type { CadenaDetalle, TraspasoEntrada } from '@/lib/types'

interface FormularioTraspaso {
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
}

/** Quien entrega es quien tiene hoy la evidencia: el último receptor que aceptó o el custodio de la escena. */
function valoresIniciales(cadena: CadenaDetalle): FormularioTraspaso {
  const ultimo = [...cadena.traspasos].reverse().find((t) => t.aceptado)
  const { fecha, hora } = ahoraEnUruguay()
  return {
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
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormularioTraspaso>({ defaultValues: valoresIniciales(cadena) })
  const aceptado = useWatch({ control, name: 'aceptado' })

  const enviar = handleSubmit(async ({ aceptado, ...resto }) => {
    setErrorGeneral(null)
    const datos = { ...resto, aceptado: aceptado === 'si' } as TraspasoEntrada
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
  })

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
        <Campo etiqueta="Dependencia" obligatorio error={errors[`${lado}_dependencia`]?.message}>
          {(a) => <Input {...a} {...register(`${lado}_dependencia`, obligatorio)} />}
        </Campo>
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
            etiqueta="Firma *"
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
        {bloquePersona('recibe', 'Funcionario receptor')}
      </div>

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
