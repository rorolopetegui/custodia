import { Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'

import { Alerta, Boton } from '@/components/ui'
import { useYo } from '@/lib/consultas'

import { CambiarPasswordPage } from './CambiarPasswordPage'
import { ContextoUsuario } from './contexto'
import { LoginPage } from './LoginPage'

/** Muestra el ingreso, el cambio obligatorio de contraseña o la app, según la sesión. */
export function RequiereSesion({ children }: { children: ReactNode }) {
  const { data: usuario, isPending, isError, error, refetch } = useYo()

  if (isPending) {
    return (
      <div className="grid min-h-dvh place-items-center bg-slate-50" role="status">
        <Loader2 className="size-6 animate-spin text-brand-600" aria-label="Cargando" />
      </div>
    )
  }
  if (isError) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <Alerta tipo="error" titulo="No se pudo conectar con el servidor">
          <p>{error.message}</p>
          <Boton variante="secundario" tamaño="sm" className="mt-3" onClick={() => void refetch()}>
            Reintentar
          </Boton>
        </Alerta>
      </div>
    )
  }
  if (!usuario) return <LoginPage />
  if (usuario.debe_cambiar_password) return <CambiarPasswordPage usuario={usuario} />
  return <ContextoUsuario.Provider value={usuario}>{children}</ContextoUsuario.Provider>
}
