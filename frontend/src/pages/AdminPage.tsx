import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import {
  ArrowRightLeft,
  Ban,
  DatabaseZap,
  FileStack,
  LayoutDashboard,
  Lock,
  Package,
  PenLine,
  RefreshCw,
  Users,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { Alerta, Boton, Cargando } from '@/components/ui'
import { DatosPrueba } from '@/features/admin/DatosPrueba'
import { GestionUsuarios } from '@/features/admin/GestionUsuarios'
import { GraficoActividad, GraficoDepartamentos } from '@/features/admin/graficos'
import { RegistroEventos } from '@/features/admin/RegistroEventos'
import { useUsuario } from '@/features/sesion/contexto'
import { useResumenAdmin } from '@/lib/consultas'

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

function Tablero() {
  const { data, isPending, isError, error } = useResumenAdmin()

  return (
    <div className="space-y-6">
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

      <RegistroEventos />
    </div>
  )
}

type Pestaña = 'tablero' | 'usuarios' | 'datos'

const PESTAÑAS: { id: Pestaña; etiqueta: string; icono: ReactNode }[] = [
  { id: 'tablero', etiqueta: 'Tablero', icono: <LayoutDashboard className="size-4" aria-hidden /> },
  { id: 'usuarios', etiqueta: 'Usuarios', icono: <Users className="size-4" aria-hidden /> },
  {
    id: 'datos',
    etiqueta: 'Datos de prueba',
    icono: <DatabaseZap className="size-4" aria-hidden />,
  },
]

export function AdminPage() {
  const usuario = useUsuario()
  const queryClient = useQueryClient()
  const [pestaña, setPestaña] = useState<Pestaña>('tablero')
  const actualizando = useIsFetching({ queryKey: ['admin'] }) > 0

  if (usuario.tipo !== 'admin') {
    return (
      <Alerta tipo="aviso" titulo="Sin acceso">
        Solo los administradores pueden ver esta sección.
      </Alerta>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Administración</h1>
          <p className="mt-1 text-sm text-slate-500">
            Estado del sistema a nivel nacional y gestión de usuarios.
          </p>
        </div>
        <Boton
          variante="secundario"
          icono={
            <RefreshCw className={actualizando ? 'size-4 animate-spin' : 'size-4'} aria-hidden />
          }
          onClick={() => void queryClient.invalidateQueries({ queryKey: ['admin'] })}
        >
          Actualizar
        </Boton>
      </div>

      <div
        role="tablist"
        aria-label="Secciones de administración"
        className="flex gap-1 border-b border-slate-200"
      >
        {PESTAÑAS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            id={`pestana-${p.id}`}
            aria-selected={pestaña === p.id}
            aria-controls={`panel-${p.id}`}
            onClick={() => setPestaña(p.id)}
            className={clsx(
              '-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
              pestaña === p.id
                ? 'border-brand-700 text-brand-800'
                : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800',
            )}
          >
            {p.icono}
            {p.etiqueta}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${pestaña}`} aria-labelledby={`pestana-${pestaña}`}>
        {pestaña === 'tablero' ? (
          <Tablero />
        ) : pestaña === 'usuarios' ? (
          <GestionUsuarios />
        ) : (
          <DatosPrueba />
        )}
      </div>
    </div>
  )
}
