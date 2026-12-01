import { clsx } from 'clsx'
import { Table2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { formatearFecha } from '@/lib/formato'
import type { ResumenAdmin } from '@/lib/types'

// Paleta categórica validada (orden fijo; ver skill dataviz). El color sigue a la serie, nunca al rango.
const SERIES = {
  creadas: { etiqueta: 'Creadas', color: '#2a78d6' },
  cerradas: { etiqueta: 'Cerradas', color: '#eb6834' },
  traspasos: { etiqueta: 'Traspasos', color: '#1baf7a' },
} as const

/** Borradores: gris neutro, porque son registros todavía incompletos (no una categoría más). */
const COLOR_BORRADOR = '#94a3b8'

type ClaveSerie = keyof typeof SERIES
type ItemLeyenda = { etiqueta: string; color: string }

function Leyenda({ items }: { items: ItemLeyenda[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {items.map((item) => (
        <li key={item.etiqueta} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: item.color }} aria-hidden />
          {item.etiqueta}
        </li>
      ))}
    </ul>
  )
}

/** Marco común: título, leyenda y alternancia gráfico / tabla (la tabla es la vista accesible). */
function MarcoGrafico({
  titulo,
  descripcion,
  leyenda,
  tabla,
  children,
}: {
  titulo: string
  descripcion: string
  leyenda: ItemLeyenda[]
  tabla: ReactNode
  children: ReactNode
}) {
  const [verTabla, setVerTabla] = useState(false)
  return (
    <section className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
      <header className="flex items-start justify-between gap-3 px-5 pt-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{titulo}</h2>
          <p className="text-sm text-slate-500">{descripcion}</p>
        </div>
        <button
          type="button"
          onClick={() => setVerTabla((v) => !v)}
          aria-pressed={verTabla}
          className={clsx(
            'inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium',
            verTabla ? 'bg-brand-50 text-brand-700' : 'text-slate-500 hover:bg-slate-100',
          )}
        >
          <Table2 className="size-3.5" aria-hidden /> {verTabla ? 'Ver gráfico' : 'Ver tabla'}
        </button>
      </header>
      <div className="px-5 pt-3">
        <Leyenda items={leyenda} />
      </div>
      <div className="p-5 pt-3">
        {verTabla ? <div className="max-h-80 overflow-auto">{tabla}</div> : children}
      </div>
    </section>
  )
}

function TablaSimple({ columnas, filas }: { columnas: string[]; filas: (string | number)[][] }) {
  return (
    <table className="w-full text-left text-sm">
      <thead className="sticky top-0 bg-white text-xs text-slate-500">
        <tr>
          {columnas.map((c, i) => (
            <th key={c} scope="col" className={clsx('py-2 font-medium', i > 0 && 'text-right')}>
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 tabular-nums">
        {filas.map((fila, i) => (
          <tr key={i}>
            {fila.map((v, j) => (
              <td
                key={j}
                className={clsx('py-1.5', j > 0 ? 'text-right text-slate-700' : 'text-slate-900')}
              >
                {v}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Tope del eje: un número par "redondo", para que la marca del medio también sea entera. */
function topeEje(maximo: number): number {
  for (let escala = 1; ; escala *= 10) {
    for (const base of [4, 6, 10, 20, 40, 60]) {
      if (base * escala >= maximo) return base * escala
    }
  }
}

const diaCorto = (fecha: string) => formatearFecha(fecha).slice(0, 5)

export function GraficoActividad({ datos }: { datos: ResumenAdmin['actividad_diaria'] }) {
  const claves: ClaveSerie[] = ['creadas', 'cerradas', 'traspasos']
  const [activo, setActivo] = useState<number | null>(null)
  const tope = topeEje(Math.max(1, ...datos.map((d) => d.creadas + d.cerradas + d.traspasos)))
  const ALTO = 192

  return (
    <MarcoGrafico
      titulo="Actividad de los últimos 30 días"
      descripcion="Cadenas creadas, registros cerrados y traspasos por día."
      leyenda={claves.map((c) => SERIES[c])}
      tabla={
        <TablaSimple
          columnas={['Día', 'Creadas', 'Cerradas', 'Traspasos']}
          filas={[...datos]
            .reverse()
            .map((d) => [formatearFecha(d.fecha), d.creadas, d.cerradas, d.traspasos])}
        />
      }
    >
      <div className="flex gap-2">
        {/* Eje Y recesivo */}
        <div
          className="relative w-6 shrink-0 text-right text-[11px] text-slate-400 tabular-nums"
          style={{ height: ALTO }}
        >
          {[tope, tope / 2, 0].map((v, i) => (
            <span
              key={v}
              className="absolute right-0 -translate-y-1/2"
              style={{ top: `${i * 50}%` }}
            >
              {v}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div
            className="pointer-events-none absolute inset-x-0 top-0"
            style={{ height: ALTO }}
            aria-hidden
          >
            {[0, 50, 100].map((p) => (
              <div
                key={p}
                className="absolute inset-x-0 border-t border-slate-100"
                style={{ top: `${p}%` }}
              />
            ))}
          </div>
          <div
            className="relative flex items-end gap-0.5"
            style={{ height: ALTO }}
            onMouseLeave={() => setActivo(null)}
          >
            {datos.map((d, i) => {
              const total = d.creadas + d.cerradas + d.traspasos
              return (
                <button
                  key={d.fecha}
                  type="button"
                  className="group relative flex h-full min-w-0 flex-1 flex-col justify-end rounded-sm outline-offset-0 hover:bg-slate-50 focus-visible:bg-slate-50"
                  onMouseEnter={() => setActivo(i)}
                  onFocus={() => setActivo(i)}
                  onBlur={() => setActivo(null)}
                  aria-label={`${formatearFecha(d.fecha)}: ${d.creadas} creadas, ${d.cerradas} cerradas, ${d.traspasos} traspasos`}
                >
                  {/* Segmentos apilados con 2px de separación; esquina redondeada solo arriba */}
                  <span className="mx-auto flex w-full max-w-4 flex-col-reverse gap-0.5">
                    {claves.map((c) =>
                      d[c] > 0 ? (
                        <span
                          key={c}
                          className="block w-full last:rounded-t-[4px]"
                          style={{
                            height: `${(d[c] / tope) * (ALTO - 2 * claves.length)}px`,
                            background: SERIES[c].color,
                          }}
                        />
                      ) : null,
                    )}
                  </span>
                  {total === 0 && (
                    <span className="mx-auto block h-px w-full max-w-4 bg-slate-200" />
                  )}
                </button>
              )
            })}
          </div>
          {activo !== null && (
            <div
              role="status"
              className="pointer-events-none absolute top-2 z-10 w-40 rounded-lg bg-slate-900 px-3 py-2 text-xs text-white shadow-lg"
              style={{
                left: `clamp(0px, calc(${((activo + 0.5) / datos.length) * 100}% - 5rem), calc(100% - 10rem))`,
              }}
            >
              <p className="mb-1 font-semibold">{formatearFecha(datos[activo].fecha)}</p>
              {claves.map((c) => (
                <p key={c} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <span
                      className="size-2 rounded-sm"
                      style={{ background: SERIES[c].color }}
                      aria-hidden
                    />
                    {SERIES[c].etiqueta}
                  </span>
                  <span className="font-semibold tabular-nums">{datos[activo][c]}</span>
                </p>
              ))}
            </div>
          )}
          <div className="mt-2 flex justify-between text-[11px] text-slate-400" aria-hidden>
            {datos
              .filter((_, i) => i % 7 === 0 || i === datos.length - 1)
              .map((d) => (
                <span key={d.fecha}>{diaCorto(d.fecha)}</span>
              ))}
          </div>
        </div>
      </div>
    </MarcoGrafico>
  )
}

export function GraficoDepartamentos({ datos }: { datos: ResumenAdmin['por_departamento'] }) {
  const filas = datos
    .map((d) => ({ ...d, total: d.cerradas + d.borradores }))
    .filter((d) => d.total > 0)
    .sort((a, b) => b.total - a.total || a.departamento.nombre.localeCompare(b.departamento.nombre))
  const maximo = Math.max(1, ...filas.map((f) => f.total))
  const colorCerrada = SERIES.cerradas.color

  return (
    <MarcoGrafico
      titulo="Cadenas por departamento"
      descripcion="Departamentos con al menos una cadena, de mayor a menor."
      leyenda={[
        { etiqueta: 'Cerradas', color: colorCerrada },
        { etiqueta: 'Borradores', color: COLOR_BORRADOR },
      ]}
      tabla={
        <TablaSimple
          columnas={['Departamento', 'Cerradas', 'Borradores', 'Total']}
          filas={filas.map((f) => [f.departamento.nombre, f.cerradas, f.borradores, f.total])}
        />
      }
    >
      {filas.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">Todavía no hay cadenas.</p>
      ) : (
        <ul className="space-y-2.5">
          {filas.map((f) => (
            <li
              key={f.departamento.id}
              className="group grid grid-cols-[7rem_1fr_2rem] items-center gap-3 text-sm"
              title={`${f.departamento.nombre}: ${f.cerradas} cerradas, ${f.borradores} borradores`}
            >
              <span className="truncate text-slate-700">
                <span className="mr-1.5 font-mono text-xs text-slate-400">
                  {f.departamento.letra}
                </span>
                {f.departamento.nombre}
              </span>
              <span className="flex h-3.5 gap-0.5">
                {f.cerradas > 0 && (
                  <span
                    className="rounded-l-[4px] last:rounded-r-[4px]"
                    style={{ width: `${(f.cerradas / maximo) * 100}%`, background: colorCerrada }}
                  />
                )}
                {f.borradores > 0 && (
                  <span
                    className="rounded-r-[4px] first:rounded-l-[4px]"
                    style={{
                      width: `${(f.borradores / maximo) * 100}%`,
                      background: COLOR_BORRADOR,
                    }}
                  />
                )}
              </span>
              <span className="text-right font-semibold text-slate-900 tabular-nums">
                {f.total}
              </span>
            </li>
          ))}
        </ul>
      )}
    </MarcoGrafico>
  )
}
