import { FlaskConical } from 'lucide-react'
import type { ReactNode } from 'react'

/** Marco de las pantallas sin sesión (ingreso y cambio de contraseña). */
export function PantallaAcceso({
  titulo,
  descripcion,
  children,
}: {
  titulo: string
  descripcion: ReactNode
  children: ReactNode
}) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-brand-900 px-4 py-10">
      {/* Fondo: degradé institucional con una retícula sutil. */}
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,var(--color-brand-700),transparent_60%)]"
      />
      <div
        aria-hidden
        className="absolute inset-0 opacity-[0.07] [background-image:linear-gradient(white_1px,transparent_1px),linear-gradient(90deg,white_1px,transparent_1px)] [background-size:32px_32px]"
      />

      <main className="relative w-full max-w-md">
        <div className="overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
          <div className="border-b border-slate-100 bg-white px-6 pt-6 pb-5">
            <img
              src="/logo-mi-dnpc.jpg"
              alt="Ministerio del Interior · Dirección Nacional de Policía Científica"
              className="mx-auto h-auto w-full max-w-sm"
              width={1200}
              height={248}
            />
          </div>
          <div className="px-6 py-7 sm:px-8">
            <p className="text-xs font-semibold tracking-widest text-brand-600 uppercase">
              Sistema Digital de Cadena de Custodia
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">{titulo}</h1>
            <p className="mt-1.5 text-sm text-slate-500">{descripcion}</p>
            <div className="mt-6">{children}</div>
          </div>
        </div>
        <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-brand-200">
          <FlaskConical className="size-3.5" aria-hidden />
          Prototipo académico: usar solo datos ficticios.
        </p>
      </main>
    </div>
  )
}
