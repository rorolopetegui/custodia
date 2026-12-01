import { useEffect, useRef, type ReactNode } from 'react'

import { Boton } from '.'

interface DialogoProps {
  abierto: boolean
  titulo: string
  children: ReactNode
  textoConfirmar: string
  variante?: 'primario' | 'peligro' | 'exito'
  cargando?: boolean
  onConfirmar: () => void
  onCerrar: () => void
}

/** Diálogo modal de confirmación sobre <dialog> nativo (foco atrapado y Escape incluidos). */
export function Dialogo({
  abierto,
  titulo,
  children,
  textoConfirmar,
  variante = 'primario',
  cargando,
  onConfirmar,
  onCerrar,
}: DialogoProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialogo = ref.current
    if (!dialogo) return
    if (abierto && !dialogo.open) dialogo.showModal()
    if (!abierto && dialogo.open) dialogo.close()
  }, [abierto])

  return (
    <dialog
      ref={ref}
      onClose={onCerrar}
      aria-labelledby="dialogo-titulo"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl p-0 shadow-xl backdrop:bg-slate-900/50"
    >
      <div className="p-6">
        <h2 id="dialogo-titulo" className="text-lg font-semibold text-slate-900">
          {titulo}
        </h2>
        <div className="mt-2 text-sm text-slate-600">{children}</div>
      </div>
      <div className="flex flex-col-reverse gap-2 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end">
        <Boton variante="secundario" onClick={onCerrar} disabled={cargando}>
          Cancelar
        </Boton>
        <Boton variante={variante} onClick={onConfirmar} cargando={cargando}>
          {textoConfirmar}
        </Boton>
      </div>
    </dialog>
  )
}
