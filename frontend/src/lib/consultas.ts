import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, type FiltrosCadenas, type FiltrosEventos } from './api'
import type { CadenaBorrador, CadenaDetalle, TraspasoEntrada } from './types'

export const claves = {
  departamentos: ['departamentos'] as const,
  cadenas: (filtros: FiltrosCadenas) => ['cadenas', filtros] as const,
  cadena: (ref: string) => ['cadena', ref] as const,
  resumenAdmin: ['admin', 'resumen'] as const,
  eventos: (filtros: FiltrosEventos) => ['admin', 'eventos', filtros] as const,
}

export function useDepartamentos() {
  return useQuery({
    queryKey: claves.departamentos,
    queryFn: api.departamentos,
    staleTime: Infinity,
  })
}

export function useCadenas(filtros: FiltrosCadenas) {
  return useQuery({
    queryKey: claves.cadenas(filtros),
    queryFn: () => api.cadenas(filtros),
    placeholderData: keepPreviousData,
  })
}

export function useCadena(ref: string) {
  return useQuery({ queryKey: claves.cadena(ref), queryFn: () => api.cadena(ref) })
}

/** Tras cualquier cambio: actualiza el detalle en caché e invalida listados y métricas. */
function useAlCambiarCadena() {
  const queryClient = useQueryClient()
  return (cadena: CadenaDetalle) => {
    queryClient.setQueryData(claves.cadena(cadena.nro_referencia), cadena)
    void queryClient.invalidateQueries({ queryKey: ['cadenas'] })
    void queryClient.invalidateQueries({ queryKey: ['admin'] })
  }
}

export function useCrearCadena() {
  return useMutation({ mutationFn: api.crearCadena, onSuccess: useAlCambiarCadena() })
}

export function useGuardarBorrador(ref: string) {
  return useMutation({
    mutationFn: (datos: CadenaBorrador) => api.guardarBorrador(ref, datos),
    onSuccess: useAlCambiarCadena(),
  })
}

export function useCerrarCadena(ref: string) {
  return useMutation({ mutationFn: () => api.cerrarCadena(ref), onSuccess: useAlCambiarCadena() })
}

export function useRegistrarTraspaso(ref: string) {
  return useMutation({
    mutationFn: (datos: TraspasoEntrada) => api.registrarTraspaso(ref, datos),
    onSuccess: useAlCambiarCadena(),
  })
}

export function useResumenAdmin(token: string) {
  return useQuery({ queryKey: claves.resumenAdmin, queryFn: () => api.admin.resumen(token) })
}

export function useEventos(token: string, filtros: FiltrosEventos) {
  return useQuery({
    queryKey: claves.eventos(filtros),
    queryFn: () => api.admin.eventos(token, filtros),
    placeholderData: keepPreviousData,
  })
}
