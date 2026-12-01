import { useEffect, useState } from 'react'

export function useDebounce<T>(valor: T, demoraMs = 300): T {
  const [retrasado, setRetrasado] = useState(valor)
  useEffect(() => {
    const id = window.setTimeout(() => setRetrasado(valor), demoraMs)
    return () => window.clearTimeout(id)
  }, [valor, demoraMs])
  return retrasado
}
