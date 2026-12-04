import { ChevronRight, FileStack, Plus, ScanLine, Search } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { EstadoInsignia } from '@/components/EstadoInsignia'
import { Paginador } from '@/components/Paginador'
import { Alerta, Boton, Cargando, Input, Select, Vacio } from '@/components/ui'
import { Dialogo } from '@/components/ui/Dialogo'
import { useUsuario } from '@/features/sesion/contexto'
import { useDepartamentoActual } from '@/lib/almacenamiento'
import { useCadenas, useCrearCadena, useDepartamentos } from '@/lib/consultas'
import { formatearFecha, formatearHora, formatearRelativo } from '@/lib/formato'
import type { EstadoCadena } from '@/lib/types'
import { useDebounce } from '@/lib/useDebounce'

const LIMITE = 20

export function CadenasPage() {
  const navigate = useNavigate()
  const usuario = useUsuario()
  const [departamentoActual] = useDepartamentoActual(usuario)
  const { data: departamentos } = useDepartamentos()
  const crear = useCrearCadena()
  const [escanear, setEscanear] = useState(false)

  const [busqueda, setBusqueda] = useState('')
  const [estado, setEstado] = useState<EstadoCadena | ''>('')
  const [departamentoId, setDepartamentoId] = useState<number | ''>('')
  const [desde, setDesde] = useState(0)
  const q = useDebounce(busqueda.trim())

  const { data, isPending, isError, error, isFetching } = useCadenas({
    q,
    estado,
    departamento_id: departamentoId,
    limit: LIMITE,
    offset: desde,
  })

  const nuevaCadena = () => {
    if (departamentoActual === null) return
    crear.mutate(departamentoActual, {
      onSuccess: (cadena) => navigate(`/cadenas/${cadena.nro_referencia}`),
    })
  }

  const filtrar =
    <T,>(setter: (v: T) => void) =>
    (valor: T) => {
      setter(valor)
      setDesde(0)
    }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Cadenas de custodia</h1>
          <p className="mt-1 text-sm text-slate-500">
            Registros de escena y su continuidad, de todos los departamentos.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* Solo ilustrativo: muestra una funcionalidad posible, no está implementada. */}
          <Boton
            tamaño="lg"
            variante="secundario"
            icono={<ScanLine className="size-5" aria-hidden />}
            onClick={() => setEscanear(true)}
          >
            Escanear
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[0.65rem] font-semibold tracking-wide text-amber-800 uppercase">
              Próximamente
            </span>
          </Boton>
          <Boton
            tamaño="lg"
            icono={<Plus className="size-5" aria-hidden />}
            onClick={nuevaCadena}
            cargando={crear.isPending}
            disabled={departamentoActual === null}
            title={
              departamentoActual === null ? 'Elegí tu departamento arriba a la derecha' : undefined
            }
          >
            Nueva cadena
          </Boton>
        </div>
      </div>

      <Dialogo
        abierto={escanear}
        titulo="Escanear formulario en papel"
        textoConfirmar="Entendido"
        onConfirmar={() => setEscanear(false)}
        onCerrar={() => setEscanear(false)}
      >
        <p>
          Próximamente: sacar una foto o subir el PDF escaneado de un formulario de cadena de
          custodia (y sus hojas de continuidad) para que el sistema reconozca los datos y precargue
          un borrador, que el funcionario revisa antes de cerrar.
        </p>
        <p className="mt-2">Esta funcionalidad todavía no está disponible.</p>
      </Dialogo>

      {departamentoActual === null && (
        <Alerta tipo="aviso" titulo="Elegí tu departamento">
          Seleccioná arriba el departamento donde estás trabajando. Su letra se usa en el Nº de
          Referencia de las cadenas nuevas.
        </Alerta>
      )}
      {crear.isError && (
        <Alerta tipo="error" titulo="No se pudo crear la cadena">
          {crear.error.message}
        </Alerta>
      )}

      <div className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
        <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-[1fr_auto_auto]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <Input
              type="search"
              value={busqueda}
              onChange={(e) => filtrar(setBusqueda)(e.target.value)}
              placeholder="Buscar por Nº de referencia, caso, SGSP o dirección"
              aria-label="Buscar cadenas"
              className="pl-9"
            />
          </div>
          <Select
            value={estado}
            onChange={(e) => filtrar(setEstado)(e.target.value as EstadoCadena | '')}
            aria-label="Filtrar por estado"
          >
            <option value="">Todos los estados</option>
            <option value="borrador">Borrador</option>
            <option value="cerrada">Cerrada</option>
          </Select>
          <Select
            value={departamentoId}
            onChange={(e) =>
              filtrar(setDepartamentoId)(e.target.value ? Number(e.target.value) : '')
            }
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
            <Alerta tipo="error" titulo="No se pudo cargar el listado">
              {error.message}
            </Alerta>
          </div>
        ) : data.items.length === 0 ? (
          <Vacio icono={<FileStack className="size-6" />} titulo="No hay cadenas para mostrar">
            {q || estado || departamentoId
              ? 'Probá con otros filtros.'
              : 'Creá la primera con el botón “Nueva cadena”.'}
          </Vacio>
        ) : (
          <div className={isFetching ? 'opacity-70 transition-opacity' : undefined}>
            {/* Tabla en pantallas medianas y grandes */}
            <table className="hidden w-full text-left text-sm md:table">
              <thead className="bg-slate-50 text-xs font-medium tracking-wide text-slate-500 uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Nº de Referencia
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Caso / SGSP
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Fecha del hecho
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Custodio actual
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Estado
                  </th>
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">Abrir</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((c) => (
                  <tr key={c.nro_referencia} className="group relative hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link
                        to={`/cadenas/${c.nro_referencia}`}
                        className="font-mono font-medium text-brand-700 after:absolute after:inset-0"
                      >
                        {c.nro_referencia}
                      </Link>
                      <div className="text-xs text-slate-500">{c.departamento.nombre}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <div>{c.nro_caso ?? <span className="text-slate-400">Sin caso</span>}</div>
                      <div className="font-mono text-xs text-slate-500">
                        {c.nro_sgsp ?? 'SGSP pendiente'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {formatearFecha(c.fecha)} {formatearHora(c.hora)}
                      <div className="text-xs text-slate-500">
                        Act. {formatearRelativo(c.actualizado_en)}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{c.custodio_actual ?? '—'}</td>
                    <td className="px-4 py-3">
                      <EstadoInsignia estado={c.estado} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <ChevronRight
                        className="ml-auto size-4 text-slate-400 group-hover:text-slate-600"
                        aria-hidden
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Tarjetas en celulares */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {data.items.map((c) => (
                <li key={c.nro_referencia}>
                  <Link
                    to={`/cadenas/${c.nro_referencia}`}
                    className="block px-4 py-3 active:bg-slate-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-medium text-brand-700">
                        {c.nro_referencia}
                      </span>
                      <EstadoInsignia estado={c.estado} />
                    </div>
                    <p className="mt-1 text-sm text-slate-700">
                      {c.departamento.nombre} · {formatearFecha(c.fecha)} {formatearHora(c.hora)}
                    </p>
                    <p className="text-xs text-slate-500">
                      Caso {c.nro_caso ?? '—'} · SGSP {c.nro_sgsp ?? 'pendiente'}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
            <Paginador total={data.total} limite={LIMITE} desde={desde} onCambiar={setDesde} />
          </div>
        )}
      </div>
    </div>
  )
}
