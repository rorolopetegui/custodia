import { createContext, useContext } from 'react'

import type { Usuario } from '@/lib/types'

export const ContextoUsuario = createContext<Usuario | null>(null)

/** Usuario con sesión iniciada. Solo se usa dentro de <RequiereSesion>. */
export function useUsuario(): Usuario {
  const usuario = useContext(ContextoUsuario)
  if (!usuario) throw new Error('useUsuario se usó fuera de <RequiereSesion>')
  return usuario
}
