import { clsx } from 'clsx'
import {
  FlaskConical,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MapPin,
  ShieldCheck,
} from 'lucide-react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'

import { Boton } from '@/components/ui'
import { useUsuario } from '@/features/sesion/contexto'
import { useDepartamentoActual } from '@/lib/almacenamiento'
import { useDepartamentos, useLogout } from '@/lib/consultas'
import { formatearCi } from '@/lib/formato'

function SelectorDepartamento() {
  const usuario = useUsuario()
  const { data: departamentos } = useDepartamentos()
  const [actual, setActual] = useDepartamentoActual(usuario)

  return (
    <label className="flex items-center gap-2 text-sm text-brand-100">
      <MapPin className="size-4 shrink-0" aria-hidden />
      <span className="sr-only">Departamento donde trabajás</span>
      <select
        value={actual ?? ''}
        onChange={(e) => setActual(Number(e.target.value))}
        className="max-w-52 rounded-md border-0 bg-brand-800 py-1.5 pr-8 pl-2 text-sm font-medium text-white ring-1 ring-brand-700 focus:ring-2 focus:ring-white focus:outline-none"
      >
        <option value="" disabled>
          Elegí departamento
        </option>
        {departamentos?.map((d) => (
          <option key={d.id} value={d.id}>
            {d.nombre} ({d.letra})
          </option>
        ))}
      </select>
    </label>
  )
}

function MenuUsuario() {
  const usuario = useUsuario()
  const logout = useLogout()
  const navigate = useNavigate()
  const iniciales = `${usuario.nombre[0] ?? ''}${usuario.apellido[0] ?? ''}`.toUpperCase()

  return (
    <div className="flex items-center gap-3">
      <div className="flex items-center gap-3 rounded-full bg-slate-50 py-1 pr-4 pl-1 ring-1 ring-slate-200">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-800 text-xs font-bold tracking-wide text-white"
        >
          {iniciales}
        </span>
        <span className="min-w-0 leading-tight">
          <span className="hidden max-w-64 truncate text-sm font-semibold text-slate-900 sm:block">
            {usuario.nombre} {usuario.apellido}
          </span>
          <span className="flex items-center gap-1.5 text-xs whitespace-nowrap text-slate-500">
            {usuario.grado && <span className="hidden sm:inline">{usuario.grado} ·</span>}
            <span className="font-mono text-slate-700">CI {formatearCi(usuario.ci)}</span>
            {usuario.tipo === 'admin' && (
              <span className="inline-flex items-center gap-0.5 rounded bg-brand-100 px-1.5 py-px text-[10px] font-semibold tracking-wide text-brand-800 uppercase">
                <ShieldCheck className="size-3" aria-hidden />
                Admin
              </span>
            )}
          </span>
        </span>
      </div>
      <Boton
        variante="secundario"
        onClick={() => {
          // Quien entre después arranca en el inicio, no en la última pantalla del anterior.
          navigate('/')
          logout.mutate()
        }}
        cargando={logout.isPending}
        icono={<LogOut className="size-4" aria-hidden />}
      >
        Salir
      </Boton>
    </div>
  )
}

const claseEnlace = ({ isActive }: { isActive: boolean }) =>
  clsx(
    'relative inline-flex items-center gap-2 px-3 py-3 text-sm font-medium transition-colors',
    'after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full',
    isActive
      ? 'text-white after:bg-amber-400'
      : 'text-brand-200 hover:text-white after:bg-transparent',
  )

export function Layout() {
  const usuario = useUsuario()

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="bg-amber-100 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
        <FlaskConical className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />
        Prototipo académico: usar solo datos ficticios.
      </div>
      <header className="shadow-sm">
        <div className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
            <Link to="/" className="flex min-w-0 items-center gap-5">
              <img
                src="/logo-mi-dnpc.jpg"
                alt="Ministerio del Interior · Dirección Nacional de Policía Científica"
                className="h-11 w-auto sm:h-14"
                width={1200}
                height={248}
              />
              <span aria-hidden className="hidden h-10 w-px bg-slate-200 lg:block" />
              <span className="hidden leading-tight lg:block">
                <span className="block text-sm font-bold text-brand-900">
                  Sistema Digital de Cadena de Custodia
                </span>
                <span className="block text-xs text-slate-500">
                  Registro · Custodia · Continuidad
                </span>
              </span>
            </Link>
            <MenuUsuario />
          </div>
        </div>
        <div className="bg-brand-900">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 px-4 sm:px-6">
            <nav className="-mb-px flex items-center" aria-label="Principal">
              <NavLink to="/" end className={claseEnlace}>
                <ListChecks className="size-4" aria-hidden /> Cadenas
              </NavLink>
              {usuario.tipo === 'admin' && (
                <NavLink to="/admin" className={claseEnlace}>
                  <LayoutDashboard className="size-4" aria-hidden /> Administración
                </NavLink>
              )}
            </nav>
            <div className="py-2">
              <SelectorDepartamento />
            </div>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>
      <footer className="border-t border-slate-200 py-4 text-center text-xs text-slate-500">
        Digitalización del Registro de Cadena de Custodia de Evidencias Físicas · Proyecto de fin de
        carrera
      </footer>
    </div>
  )
}
