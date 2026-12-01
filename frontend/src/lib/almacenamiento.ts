import { useCallback, useSyncExternalStore } from 'react'

// localStorage puede fallar (modo privado, almacenamiento bloqueado): la app sigue funcionando
// y solo pierde la preferencia guardada.

const oyentes = new Set<() => void>()

function leer(clave: string): string | null {
  try {
    return window.localStorage.getItem(clave)
  } catch {
    return null
  }
}

function escribir(clave: string, valor: string | null) {
  try {
    if (valor === null) window.localStorage.removeItem(clave)
    else window.localStorage.setItem(clave, valor)
  } catch {
    // Sin persistencia: se ignora.
  }
  oyentes.forEach((oyente) => oyente())
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente)
  window.addEventListener('storage', oyente)
  return () => {
    oyentes.delete(oyente)
    window.removeEventListener('storage', oyente)
  }
}

export function usePreferencia(clave: string): [string | null, (valor: string | null) => void] {
  const valor = useSyncExternalStore(suscribir, () => leer(clave))
  const actualizar = useCallback((nuevo: string | null) => escribir(clave, nuevo), [clave])
  return [valor, actualizar]
}

const CLAVE_DEPARTAMENTO = 'custodia.departamento'

/** Departamento donde trabaja quien usa este dispositivo (define la letra de las cadenas nuevas). */
export function useDepartamentoActual(): [number | null, (id: number) => void] {
  const [valor, actualizar] = usePreferencia(CLAVE_DEPARTAMENTO)
  const id = valor ? Number(valor) : null
  const setId = useCallback((nuevo: number) => actualizar(String(nuevo)), [actualizar])
  return [Number.isInteger(id) ? id : null, setId]
}

// La clave de administrador se guarda solo durante la sesión del navegador.
const CLAVE_ADMIN = 'custodia.admin'

export const tokenAdmin = {
  leer: (): string | null => {
    try {
      return window.sessionStorage.getItem(CLAVE_ADMIN)
    } catch {
      return null
    }
  },
  guardar: (token: string | null) => {
    try {
      if (token) window.sessionStorage.setItem(CLAVE_ADMIN, token)
      else window.sessionStorage.removeItem(CLAVE_ADMIN)
    } catch {
      // Sin persistencia: habrá que volver a ingresar la clave al recargar.
    }
  },
}
