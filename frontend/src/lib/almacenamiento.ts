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

/**
 * Departamento donde trabaja el usuario en este dispositivo (define la letra de las cadenas
 * nuevas). Arranca en el departamento asignado al usuario y se puede cambiar.
 */
export function useDepartamentoActual(usuario: {
  ci: string
  departamento: { id: number } | null
}): [number | null, (id: number) => void] {
  const [valor, actualizar] = usePreferencia(`custodia.departamento.${usuario.ci}`)
  const elegido = valor ? Number(valor) : null
  const setId = useCallback((nuevo: number) => actualizar(String(nuevo)), [actualizar])
  const id = Number.isInteger(elegido) ? elegido : (usuario.departamento?.id ?? null)
  return [id, setId]
}
