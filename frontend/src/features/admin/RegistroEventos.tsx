import { clsx } from 'clsx'
import {
  ArrowRightLeft,
  Ban,
  FilePlus2,
  History,
  Lock,
  PencilLine,
  Save,
  Search,
  Undo2,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { Paginador } from '@/components/Paginador'
import { Alerta, Cargando, Input, Select, Vacio } from '@/components/ui'
import { useDepartamentos, useEventos } from '@/lib/consultas'
import { EVENTOS, formatearCi, formatearRelativo } from '@/lib/formato'
import type { Evento, TipoEvento } from '@/lib/types'
import { useDebounce } from '@/lib/useDebounce'

const LIMITE = 25

// Cada tipo lleva ícono + etiqueta: el color nunca es la única pista.
const ESTILO: Record<TipoEvento, { icono: LucideIcon; clase: string }> = {
  cadena_creada: { icono: FilePlus2, clase: 'bg-brand-50 text-brand-700 ring-brand-200' },
  borrador_guardado: { icono: Save, clase: 'bg-slate-100 text-slate-600 ring-slate-200' },
  cadena_cerrada: { icono: Lock, clase: 'bg-indigo-50 text-indigo-700 ring-indigo-200' },
  traspaso_aceptado: {
    icono: ArrowRightLeft,
    clase: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  traspaso_rechazado: { icono: Ban, clase: 'bg-red-50 text-red-700 ring-red-200' },
  cadena_modificada: { icono: PencilLine, clase: 'bg-amber-50 text-amber-800 ring-amber-200' },
  modificacion_revertida: { icono: Undo2, clase: 'bg-orange-50 text-orange-800 ring-orange-200' },
}

const formatoDia = new Intl.DateTimeFormat('es-UY', {
  timeZone: 'America/Montevideo',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})
const formatoHora = new Intl.DateTimeFormat('es-UY', {
  timeZone: 'America/Montevideo',
  hour: '2-digit',
  minute: '2-digit',
})

function agruparPorDia(eventos: Evento[]): [string, Evento[]][] {
  const grupos = new Map<string, Evento[]>()
  for (const evento of eventos) {
    const dia = formatoDia.format(new Date(evento.ocurrido_en))
    grupos.set(dia, [...(grupos.get(dia) ?? []), evento])
  }
  return [...grupos]
}

export function RegistroEventos() {
  const { data: departamentos } = useDepartamentos()
  const [tipo, setTipo] = useState<TipoEvento | ''>('')
  const [departamentoId, setDepartamentoId] = useState<number | ''>('')
  const [referencia, setReferencia] = useState('')
  const [desde, setDesde] = useState(0)
  const nroReferencia = useDebounce(referencia.trim())

  const { data, isPending, isError, error, isFetching } = useEventos({
    tipo,
    departamento_id: departamentoId,
    nro_referencia: nroReferencia,
    limit: LIMITE,
    offset: desde,
  })

  return (
    <section className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
      <header className="border-b border-slate-200 px-5 py-4">
        <h2 className="text-base font-semibold text-slate-900">Registro de eventos</h2>
        <p className="text-sm text-slate-500">
          Auditoría de todo lo que se hizo en el sistema, del más reciente al más antiguo.
        </p>
      </header>

      <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
            aria-hidden
          />
          <Input
            value={referencia}
            onChange={(e) => {
              setReferencia(e.target.value)
              setDesde(0)
            }}
            placeholder="Nº de referencia"
            aria-label="Filtrar por Nº de referencia"
            className="pl-9 font-mono"
            maxLength={9}
          />
        </div>
        <Select
          value={tipo}
          onChange={(e) => {
            setTipo(e.target.value as TipoEvento | '')
            setDesde(0)
          }}
          aria-label="Filtrar por tipo de evento"
        >
          <option value="">Todos los eventos</option>
          {Object.entries(EVENTOS).map(([valor, etiqueta]) => (
            <option key={valor} value={valor}>
              {etiqueta}
            </option>
          ))}
        </Select>
        <Select
          value={departamentoId}
          onChange={(e) => {
            setDepartamentoId(e.target.value ? Number(e.target.value) : '')
            setDesde(0)
          }}
          aria-label="Filtrar por departamento"
        >
          <option value="">Todos los departamentos</option>
          {departamentos?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nombre}
            </option>
          ))}
        </Select>
      </div>

      {isPending ? (
        <Cargando />
      ) : isError ? (
        <div className="p-4">
          <Alerta tipo="error" titulo="No se pudieron cargar los eventos">
            {error.message}
          </Alerta>
        </div>
      ) : data.items.length === 0 ? (
        <Vacio icono={<History className="size-6" />} titulo="Sin eventos">
          No hay eventos que coincidan con los filtros.
        </Vacio>
      ) : (
        <div className={clsx(isFetching && 'opacity-70 transition-opacity')}>
          {agruparPorDia(data.items).map(([dia, eventos]) => (
            <div key={dia}>
              <h3 className="sticky top-0 z-[1] border-y border-slate-100 bg-slate-50/95 px-5 py-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase backdrop-blur first:border-t-0">
                {dia}
              </h3>
              <ol className="px-5 py-2">
                {eventos.map((evento, i) => {
                  const { icono: Icono, clase } = ESTILO[evento.tipo]
                  return (
                    <li key={evento.id} className="relative flex gap-4 py-2.5">
                      {i < eventos.length - 1 && (
                        <span
                          className="absolute top-11 bottom-0 left-[17px] w-px bg-slate-200"
                          aria-hidden
                        />
                      )}
                      <span
                        className={clsx(
                          'relative grid size-9 shrink-0 place-items-center rounded-full ring-1',
                          clase,
                        )}
                      >
                        <Icono className="size-4" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <p className="text-sm text-slate-900">
                            <span className="font-semibold">{EVENTOS[evento.tipo]}</span>
                            {' · '}
                            <Link
                              to={`/cadenas/${evento.nro_referencia}`}
                              className="font-mono font-medium text-brand-700 hover:underline"
                            >
                              {evento.nro_referencia}
                            </Link>
                          </p>
                          <time
                            dateTime={evento.ocurrido_en}
                            title={formatearRelativo(evento.ocurrido_en)}
                            className="text-xs text-slate-500 tabular-nums"
                          >
                            {formatoHora.format(new Date(evento.ocurrido_en))}
                          </time>
                        </div>
                        <p className="text-sm text-slate-600">
                          {evento.detalle && <span>{evento.detalle} · </span>}
                          <span className="text-slate-500">{evento.departamento.nombre}</span>
                        </p>
                        {evento.usuario && (
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                            <UserRound className="size-3.5" aria-hidden />
                            {[evento.usuario.grado, evento.usuario.nombre, evento.usuario.apellido]
                              .filter(Boolean)
                              .join(' ')}
                            <span className="font-mono">· CI {formatearCi(evento.usuario.ci)}</span>
                          </p>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ol>
            </div>
          ))}
          <Paginador total={data.total} limite={LIMITE} desde={desde} onCambiar={setDesde} />
        </div>
      )}
    </section>
  )
}
