import { clsx } from 'clsx'
import { FlaskConical, LayoutDashboard, ListChecks, MapPin, ShieldCheck } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'

import { useDepartamentoActual } from '@/lib/almacenamiento'
import { useDepartamentos } from '@/lib/consultas'

function SelectorDepartamento() {
  const { data: departamentos } = useDepartamentos()
  const [actual, setActual] = useDepartamentoActual()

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

const claseEnlace = ({ isActive }: { isActive: boolean }) =>
  clsx(
    'inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors',
    isActive ? 'bg-brand-800 text-white' : 'text-brand-100 hover:bg-brand-800/60 hover:text-white',
  )

export function Layout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="bg-amber-100 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
        <FlaskConical className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />
        Prototipo académico: usar solo datos ficticios.
      </div>
      <header className="bg-brand-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
          <NavLink to="/" className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-lg bg-white/10 ring-1 ring-white/20">
              <ShieldCheck className="size-5 text-teal-300" aria-hidden />
            </span>
            <span className="leading-tight">
              <span className="block text-sm font-semibold">Cadena de Custodia</span>
              <span className="block text-xs text-brand-200">
                Policía Científica · Registro digital
              </span>
            </span>
          </NavLink>
          <nav className="flex items-center gap-1" aria-label="Principal">
            <NavLink to="/" end className={claseEnlace}>
              <ListChecks className="size-4" aria-hidden /> Cadenas
            </NavLink>
            <NavLink to="/admin" className={claseEnlace}>
              <LayoutDashboard className="size-4" aria-hidden /> Administración
            </NavLink>
          </nav>
          <SelectorDepartamento />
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
