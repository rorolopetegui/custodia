import {
  ArrowRightLeft,
  Ban,
  FileStack,
  KeyRound,
  Lock,
  LogOut,
  Package,
  PenLine,
  RefreshCw,
} from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'

import { Alerta, Boton, Campo, Cargando, Input } from '@/components/ui'
import { GraficoActividad, GraficoDepartamentos } from '@/features/admin/graficos'
import { RegistroEventos } from '@/features/admin/RegistroEventos'
import { api, ApiError } from '@/lib/api'
import { tokenAdmin } from '@/lib/almacenamiento'
import { useResumenAdmin } from '@/lib/consultas'

function AccesoAdmin({ onIngresar }: { onIngresar: (token: string) => void }) {
  const [clave, setClave] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [verificando, setVerificando] = useState(false)

  const ingresar = async (e: FormEvent) => {
    e.preventDefault()
    setVerificando(true)
    setError(null)
    try {
      await api.admin.verificar(clave)
      tokenAdmin.guardar(clave)
      onIngresar(clave)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error inesperado')
    } finally {
      setVerificando(false)
    }
  }

  return (
    <div className="mx-auto max-w-sm py-10">
      <div className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <div className="mb-5 grid size-11 place-items-center rounded-full bg-brand-50 text-brand-700">
          <KeyRound className="size-5" aria-hidden />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Panel de administración</h1>
        <p className="mt-1 text-sm text-slate-500">
          Ingresá la clave de administrador para ver métricas y eventos.
        </p>
        <form onSubmit={ingresar} className="mt-6 space-y-4">
          <Campo etiqueta="Clave" error={error ?? undefined}>
            {(a) => (
              <Input
                {...a}
                type="password"
                value={clave}
                onChange={(e) => setClave(e.target.value)}
                autoComplete="current-password"
                autoFocus
                required
              />
            )}
          </Campo>
          <Boton type="submit" className="w-full" cargando={verificando} disabled={!clave}>
            Ingresar
          </Boton>
        </form>
      </div>
    </div>
  )
}

function Indicador({
  etiqueta,
  valor,
  icono,
  nota,
}: {
  etiqueta: string
  valor: number
  icono: ReactNode
  nota?: string
}) {
  return (
    <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="flex items-center justify-between gap-2 text-slate-500">
        <p className="text-xs font-medium tracking-wide uppercase">{etiqueta}</p>
        {icono}
      </div>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
        {valor}
      </p>
      {nota && <p className="mt-0.5 text-xs text-slate-500">{nota}</p>}
    </div>
  )
}

function Tablero({ token, onSalir }: { token: string; onSalir: () => void }) {
  const queryClient = useQueryClient()
  const { data, isPending, isError, error, isFetching } = useResumenAdmin(token)

  // Si la clave guardada dejó de ser válida, vuelve a pedirla.
  const claveInvalida = isError && error instanceof ApiError && error.status === 401
  useEffect(() => {
    if (claveInvalida) onSalir()
  }, [claveInvalida, onSalir])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Administración</h1>
          <p className="mt-1 text-sm text-slate-500">Estado del sistema a nivel nacional.</p>
        </div>
        <div className="flex gap-2">
          <Boton
            variante="secundario"
            icono={
              <RefreshCw className={isFetching ? 'size-4 animate-spin' : 'size-4'} aria-hidden />
            }
            onClick={() => void queryClient.invalidateQueries({ queryKey: ['admin'] })}
          >
            Actualizar
          </Boton>
          <Boton
            variante="fantasma"
            icono={<LogOut className="size-4" aria-hidden />}
            onClick={onSalir}
          >
            Salir
          </Boton>
        </div>
      </div>

      {isPending ? (
        <Cargando texto="Cargando métricas…" />
      ) : isError ? (
        <Alerta tipo="error" titulo="No se pudieron cargar las métricas">
          {error.message}
        </Alerta>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
            <Indicador
              etiqueta="Cadenas"
              valor={data.totales.cadenas}
              icono={<FileStack className="size-4" aria-hidden />}
            />
            <Indicador
              etiqueta="Cerradas"
              valor={data.totales.cerradas}
              icono={<Lock className="size-4" aria-hidden />}
              nota={
                data.totales.cadenas
                  ? `${Math.round((data.totales.cerradas / data.totales.cadenas) * 100)}% del total`
                  : undefined
              }
            />
            <Indicador
              etiqueta="Borradores"
              valor={data.totales.borradores}
              icono={<PenLine className="size-4" aria-hidden />}
            />
            <Indicador
              etiqueta="Evidencias"
              valor={data.totales.evidencias}
              icono={<Package className="size-4" aria-hidden />}
              nota="elementos registrados"
            />
            <Indicador
              etiqueta="Traspasos"
              valor={data.totales.traspasos}
              icono={<ArrowRightLeft className="size-4" aria-hidden />}
            />
            <Indicador
              etiqueta="Rechazos"
              valor={data.totales.rechazos}
              icono={<Ban className="size-4" aria-hidden />}
              nota="traspasos rechazados"
            />
          </div>
          <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
            <GraficoActividad datos={data.actividad_diaria} />
            <GraficoDepartamentos datos={data.por_departamento} />
          </div>
        </>
      )}

      <RegistroEventos token={token} />
    </div>
  )
}

export function AdminPage() {
  const queryClient = useQueryClient()
  const [token, setToken] = useState<string | null>(() => tokenAdmin.leer())

  const salir = useCallback(() => {
    tokenAdmin.guardar(null)
    queryClient.removeQueries({ queryKey: ['admin'] })
    setToken(null)
  }, [queryClient])

  return token ? <Tablero token={token} onSalir={salir} /> : <AccesoAdmin onIngresar={setToken} />
}
