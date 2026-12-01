import { clsx } from 'clsx'
import { KeyRound, Pencil, Search, ShieldCheck, UserPlus, Users } from 'lucide-react'
import { useState } from 'react'

import { Paginador } from '@/components/Paginador'
import { Alerta, Boton, Cargando, Input, Insignia, Vacio } from '@/components/ui'
import { Dialogo } from '@/components/ui/Dialogo'
import { useUsuario } from '@/features/sesion/contexto'
import { useResetearPassword, useUsuarios } from '@/lib/consultas'
import { formatearCi, PASSWORD_INICIAL, TIPOS_USUARIO } from '@/lib/formato'
import type { Usuario } from '@/lib/types'
import { useDebounce } from '@/lib/useDebounce'

import { FormularioUsuario } from './FormularioUsuario'

const LIMITE = 20

function Avatar({ usuario }: { usuario: Usuario }) {
  return (
    <span
      aria-hidden
      className={clsx(
        'grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold',
        usuario.activo ? 'bg-brand-100 text-brand-800' : 'bg-slate-100 text-slate-400',
      )}
    >
      {`${usuario.nombre[0] ?? ''}${usuario.apellido[0] ?? ''}`.toUpperCase()}
    </span>
  )
}

function EstadoUsuario({ usuario }: { usuario: Usuario }) {
  if (!usuario.activo) return <Insignia color="gris">Desactivado</Insignia>
  if (usuario.debe_cambiar_password) return <Insignia color="ambar">Contraseña inicial</Insignia>
  return <Insignia color="verde">Activo</Insignia>
}

function TipoUsuarioInsignia({ usuario }: { usuario: Usuario }) {
  return usuario.tipo === 'admin' ? (
    <Insignia color="azul">
      <ShieldCheck className="size-3" aria-hidden />
      {TIPOS_USUARIO.admin}
    </Insignia>
  ) : (
    <Insignia>{TIPOS_USUARIO.oficial}</Insignia>
  )
}

const nombreConGrado = (u: Usuario) => [u.grado, u.nombre, u.apellido].filter(Boolean).join(' ')

export function GestionUsuarios() {
  const yo = useUsuario()
  const [busqueda, setBusqueda] = useState('')
  const [desde, setDesde] = useState(0)
  const q = useDebounce(busqueda.trim())
  const { data, isPending, isError, error, isFetching } = useUsuarios({
    q,
    limit: LIMITE,
    offset: desde,
  })

  const [formulario, setFormulario] = useState<{ usuario: Usuario | null } | null>(null)
  const [aResetear, setAResetear] = useState<Usuario | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const resetear = useResetearPassword()

  const confirmarReseteo = () => {
    if (!aResetear) return
    resetear.mutate(aResetear.id, {
      onSuccess: (u) => {
        setAviso(
          `Se reseteó la contraseña de ${u.nombre} ${u.apellido}. Ahora es ${PASSWORD_INICIAL} y la tiene que cambiar al entrar.`,
        )
        setAResetear(null)
      },
    })
  }

  const acciones = (u: Usuario) => (
    <div className="flex justify-end gap-1">
      <Boton
        variante="fantasma"
        tamaño="sm"
        icono={<Pencil className="size-3.5" aria-hidden />}
        onClick={() => setFormulario({ usuario: u })}
        aria-label={`Editar a ${u.nombre} ${u.apellido}`}
      >
        Editar
      </Boton>
      <Boton
        variante="fantasma"
        tamaño="sm"
        icono={<KeyRound className="size-3.5" aria-hidden />}
        onClick={() => setAResetear(u)}
        aria-label={`Resetear la contraseña de ${u.nombre} ${u.apellido}`}
      >
        Resetear
      </Boton>
    </div>
  )

  return (
    <section className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Usuarios</h2>
          <p className="text-sm text-slate-500">Oficiales con acceso al sistema.</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <Input
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value)
                setDesde(0)
              }}
              placeholder="Buscar por cédula o nombre"
              aria-label="Buscar usuarios"
              className="pl-9"
            />
          </div>
          <Boton
            icono={<UserPlus className="size-4" aria-hidden />}
            onClick={() => setFormulario({ usuario: null })}
          >
            Nuevo usuario
          </Boton>
        </div>
      </header>

      {aviso && (
        <div className="px-5 pt-4">
          <Alerta tipo="exito">{aviso}</Alerta>
        </div>
      )}

      {isPending ? (
        <Cargando texto="Cargando usuarios…" />
      ) : isError ? (
        <div className="p-5">
          <Alerta tipo="error" titulo="No se pudieron cargar los usuarios">
            {error.message}
          </Alerta>
        </div>
      ) : data.items.length === 0 ? (
        <Vacio icono={<Users className="size-6" aria-hidden />} titulo="No hay usuarios">
          {q ? 'Ningún usuario coincide con la búsqueda.' : 'Creá el primero con “Nuevo usuario”.'}
        </Vacio>
      ) : (
        <div className={clsx('transition-opacity', isFetching && 'opacity-60')}>
          {/* Escritorio: tabla */}
          <table className="hidden w-full text-left text-sm md:table">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium tracking-wide text-slate-500 uppercase">
              <tr>
                <th scope="col" className="px-5 py-3">
                  Usuario
                </th>
                <th scope="col" className="px-3 py-3">
                  Cédula
                </th>
                <th scope="col" className="px-3 py-3">
                  Tipo
                </th>
                <th scope="col" className="px-3 py-3">
                  Departamento
                </th>
                <th scope="col" className="px-3 py-3">
                  Estado
                </th>
                <th scope="col" className="px-5 py-3">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((u) => (
                <tr key={u.id} className={clsx(!u.activo && 'text-slate-400')}>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar usuario={u} />
                      <div className="min-w-0">
                        <p
                          className={clsx(
                            'truncate font-medium',
                            u.activo ? 'text-slate-900' : 'text-slate-500',
                          )}
                        >
                          {nombreConGrado(u)}
                          {u.id === yo.id && (
                            <span className="ml-1.5 text-xs font-normal text-slate-500">(vos)</span>
                          )}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {[u.email, u.telefono].filter(Boolean).join(' · ') || '—'}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono whitespace-nowrap text-slate-700 tabular-nums">
                    {formatearCi(u.ci)}
                  </td>
                  <td className="px-3 py-3">
                    <TipoUsuarioInsignia usuario={u} />
                  </td>
                  <td className="px-3 py-3">
                    <p className="text-slate-700">{u.departamento?.nombre ?? '—'}</p>
                    {u.dependencia && <p className="text-xs text-slate-500">{u.dependencia}</p>}
                  </td>
                  <td className="px-3 py-3">
                    <EstadoUsuario usuario={u} />
                  </td>
                  <td className="px-5 py-3">{acciones(u)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Móvil: tarjetas */}
          <ul className="divide-y divide-slate-100 md:hidden">
            {data.items.map((u) => (
              <li key={u.id} className="space-y-3 px-5 py-4">
                <div className="flex items-start gap-3">
                  <Avatar usuario={u} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900">{nombreConGrado(u)}</p>
                    <p className="font-mono text-xs text-slate-600">CI {formatearCi(u.ci)}</p>
                    <p className="text-xs text-slate-500">
                      {[u.departamento?.nombre, u.dependencia].filter(Boolean).join(' · ') || '—'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-1.5">
                    <TipoUsuarioInsignia usuario={u} />
                    <EstadoUsuario usuario={u} />
                  </div>
                  {acciones(u)}
                </div>
              </li>
            ))}
          </ul>

          <Paginador total={data.total} limite={LIMITE} desde={desde} onCambiar={setDesde} />
        </div>
      )}

      <FormularioUsuario
        abierto={formulario !== null}
        usuario={formulario?.usuario ?? null}
        esUnoMismo={formulario?.usuario?.id === yo.id}
        onCerrar={() => setFormulario(null)}
        onGuardado={(u, nuevo) => {
          setFormulario(null)
          setAviso(
            nuevo
              ? `Usuario ${u.nombre} ${u.apellido} creado. Entra con su cédula y la contraseña ${PASSWORD_INICIAL}.`
              : `Se guardaron los cambios de ${u.nombre} ${u.apellido}.`,
          )
        }}
      />

      <Dialogo
        abierto={aResetear !== null}
        titulo="Resetear contraseña"
        textoConfirmar="Resetear"
        variante="peligro"
        cargando={resetear.isPending}
        onConfirmar={confirmarReseteo}
        onCerrar={() => setAResetear(null)}
      >
        {aResetear && (
          <p>
            La contraseña de <strong>{nombreConGrado(aResetear)}</strong> vuelve a ser{' '}
            <span className="font-mono">{PASSWORD_INICIAL}</span> y se cierran sus sesiones
            abiertas. Va a tener que elegir una nueva al entrar.
          </p>
        )}
        {resetear.isError && <p className="mt-2 text-red-600">{resetear.error.message}</p>}
      </Dialogo>
    </section>
  )
}
