import { clsx } from 'clsx'
import { ShieldCheck, UserRound } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { useForm, useWatch, type FieldPath } from 'react-hook-form'

import { Alerta, Boton, Campo, Input, Select } from '@/components/ui'
import { ApiError } from '@/lib/api'
import { useCrearUsuario, useDepartamentos, useEditarUsuario } from '@/lib/consultas'
import { GRADOS, PASSWORD_INICIAL, TIPOS_USUARIO } from '@/lib/formato'
import type { TipoUsuario, Usuario } from '@/lib/types'

interface Formulario {
  ci: string
  tipo: TipoUsuario
  nombre: string
  apellido: string
  grado: string
  departamento_id: string
  dependencia: string
  telefono: string
  email: string
  activo: boolean
}

function aFormulario(u: Usuario | null): Formulario {
  return {
    ci: u?.ci ?? '',
    tipo: u?.tipo ?? 'oficial',
    nombre: u?.nombre ?? '',
    apellido: u?.apellido ?? '',
    grado: u?.grado ?? '',
    departamento_id: u?.departamento ? String(u.departamento.id) : '',
    dependencia: u?.dependencia ?? '',
    telefono: u?.telefono ?? '',
    email: u?.email ?? '',
    activo: u?.activo ?? true,
  }
}

const TIPOS: { valor: TipoUsuario; descripcion: string; icono: typeof UserRound }[] = [
  { valor: 'oficial', descripcion: 'Registra cadenas y traspasos.', icono: UserRound },
  {
    valor: 'admin',
    descripcion: 'Además ve el tablero, los eventos y gestiona usuarios.',
    icono: ShieldCheck,
  },
]

interface Props {
  /** null = alta de un usuario nuevo. */
  usuario: Usuario | null
  abierto: boolean
  /** No se puede quitar el rol de admin ni desactivar a sí mismo. */
  esUnoMismo: boolean
  onCerrar: () => void
  onGuardado: (usuario: Usuario, nuevo: boolean) => void
}

export function FormularioUsuario({ usuario, abierto, esUnoMismo, onCerrar, onGuardado }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const idTitulo = useId()
  const { data: departamentos } = useDepartamentos()
  const crear = useCrearUsuario()
  const editar = useEditarUsuario()
  const mutacion = usuario ? editar : crear
  const { reset: limpiarCrear } = crear
  const { reset: limpiarEditar } = editar

  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors },
  } = useForm<Formulario>({ defaultValues: aFormulario(usuario) })

  useEffect(() => {
    const dialogo = ref.current
    if (!dialogo) return
    if (abierto) {
      reset(aFormulario(usuario))
      limpiarCrear()
      limpiarEditar()
      if (!dialogo.open) dialogo.showModal()
    } else if (dialogo.open) {
      dialogo.close()
    }
  }, [abierto, usuario, reset, limpiarCrear, limpiarEditar])

  const tipo = useWatch({ control, name: 'tipo' })

  const guardar = handleSubmit((f) => {
    // Los controles deshabilitados no llegan en `f`: para uno mismo se mantienen tipo y estado.
    const datos = {
      tipo: esUnoMismo && usuario ? usuario.tipo : f.tipo,
      nombre: f.nombre,
      apellido: f.apellido,
      grado: f.grado || null,
      departamento_id: f.departamento_id ? Number(f.departamento_id) : null,
      dependencia: f.dependencia || null,
      telefono: f.telefono || null,
      email: f.email || null,
    }
    const alTerminar = {
      onSuccess: (guardado: Usuario) => onGuardado(guardado, !usuario),
      onError: (error: Error) => {
        if (!(error instanceof ApiError)) return
        for (const { campo, mensaje } of error.errores) {
          if (campo in f) setError(campo as FieldPath<Formulario>, { message: mensaje })
        }
      },
    }
    if (usuario)
      editar.mutate(
        { id: usuario.id, datos: { ...datos, activo: esUnoMismo || f.activo } },
        alTerminar,
      )
    else crear.mutate({ ...datos, ci: f.ci }, alTerminar)
  })

  const errorGeneral =
    mutacion.error instanceof ApiError &&
    !mutacion.error.errores.some((e) => e.campo in aFormulario(null))
      ? mutacion.error.message
      : undefined

  return (
    <dialog
      ref={ref}
      onClose={onCerrar}
      aria-labelledby={idTitulo}
      className="m-auto w-[calc(100%-2rem)] max-w-2xl rounded-xl p-0 shadow-xl backdrop:bg-slate-900/50"
    >
      <form onSubmit={(e) => void guardar(e)} noValidate>
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 id={idTitulo} className="text-lg font-semibold text-slate-900">
            {usuario ? 'Editar usuario' : 'Nuevo usuario'}
          </h2>
          {!usuario && (
            <p className="mt-0.5 text-sm text-slate-500">
              Entra con la contraseña <span className="font-mono">{PASSWORD_INICIAL}</span> y tiene
              que cambiarla en el primer ingreso.
            </p>
          )}
        </div>

        <div className="max-h-[70dvh] space-y-5 overflow-y-auto px-6 py-5">
          {errorGeneral && <Alerta tipo="error">{errorGeneral}</Alerta>}

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-700">Tipo de usuario</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {TIPOS.map(({ valor, descripcion, icono: Icono }) => (
                <label
                  key={valor}
                  className={clsx(
                    'flex cursor-pointer gap-3 rounded-lg p-3 ring-1 transition-colors',
                    tipo === valor
                      ? 'bg-brand-50 ring-2 ring-brand-500'
                      : 'ring-slate-200 hover:bg-slate-50',
                    esUnoMismo && 'cursor-not-allowed opacity-60',
                  )}
                >
                  <input
                    type="radio"
                    value={valor}
                    className="sr-only"
                    disabled={esUnoMismo}
                    {...register('tipo')}
                  />
                  <Icono className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">
                      {TIPOS_USUARIO[valor]}
                    </span>
                    <span className="block text-xs text-slate-500">{descripcion}</span>
                  </span>
                </label>
              ))}
            </div>
            {esUnoMismo && (
              <p className="mt-1.5 text-xs text-slate-500">
                No podés cambiar tu propio tipo de usuario: otro administrador tiene que hacerlo.
              </p>
            )}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              etiqueta="Cédula de identidad"
              error={errors.ci?.message}
              ayuda={usuario ? 'La cédula no se puede cambiar.' : undefined}
              obligatorio
            >
              {(a) => (
                <Input
                  {...a}
                  {...register('ci', { required: 'Campo obligatorio' })}
                  inputMode="numeric"
                  placeholder="1.234.567-8"
                  disabled={!!usuario}
                  autoComplete="off"
                />
              )}
            </Campo>
            <Campo etiqueta="Grado" error={errors.grado?.message}>
              {(a) => (
                <>
                  <Input {...a} {...register('grado')} list="grados" autoComplete="off" />
                  <datalist id="grados">
                    {GRADOS.map((g) => (
                      <option key={g} value={g} />
                    ))}
                  </datalist>
                </>
              )}
            </Campo>
            <Campo etiqueta="Nombre" error={errors.nombre?.message} obligatorio>
              {(a) => (
                <Input
                  {...a}
                  {...register('nombre', { required: 'Campo obligatorio' })}
                  autoComplete="off"
                />
              )}
            </Campo>
            <Campo etiqueta="Apellido" error={errors.apellido?.message} obligatorio>
              {(a) => (
                <Input
                  {...a}
                  {...register('apellido', { required: 'Campo obligatorio' })}
                  autoComplete="off"
                />
              )}
            </Campo>
            <Campo
              etiqueta="Departamento"
              error={errors.departamento_id?.message}
              ayuda="Se usa por defecto al crear cadenas."
            >
              {(a) => (
                <Select {...a} {...register('departamento_id')}>
                  <option value="">Sin asignar</option>
                  {departamentos?.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nombre}
                    </option>
                  ))}
                </Select>
              )}
            </Campo>
            <Campo etiqueta="Dependencia / unidad" error={errors.dependencia?.message}>
              {(a) => (
                <Input
                  {...a}
                  {...register('dependencia')}
                  placeholder="Policía Científica Maldonado"
                  autoComplete="off"
                />
              )}
            </Campo>
            <Campo etiqueta="Teléfono" error={errors.telefono?.message}>
              {(a) => <Input {...a} {...register('telefono')} type="tel" autoComplete="off" />}
            </Campo>
            <Campo etiqueta="Email" error={errors.email?.message}>
              {(a) => <Input {...a} {...register('email')} type="email" autoComplete="off" />}
            </Campo>
          </div>

          {usuario && (
            <label
              className={clsx(
                'flex items-start gap-3 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200',
                esUnoMismo ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
              )}
            >
              <input
                type="checkbox"
                className="mt-0.5 size-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
                disabled={esUnoMismo}
                {...register('activo')}
              />
              <span>
                <span className="block text-sm font-medium text-slate-900">Usuario activo</span>
                <span className="block text-xs text-slate-500">
                  Un usuario desactivado no puede entrar. Se conserva para no perder la autoría de
                  lo que registró.
                </span>
              </span>
            </label>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end">
          <Boton variante="secundario" onClick={onCerrar} disabled={mutacion.isPending}>
            Cancelar
          </Boton>
          <Boton type="submit" cargando={mutacion.isPending}>
            {usuario ? 'Guardar cambios' : 'Crear usuario'}
          </Boton>
        </div>
      </form>
    </dialog>
  )
}
