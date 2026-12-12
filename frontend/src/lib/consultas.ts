import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  api,
  ApiError,
  type FiltrosCadenas,
  type FiltrosEventos,
  type FiltrosUsuarios,
} from './api'
import type {
  CadenaBorrador,
  CadenaDetalle,
  CadenaModificacion,
  TraspasoEntrada,
  Usuario,
  UsuarioDatos,
} from './types'

export const claves = {
  yo: ['yo'] as const,
  usuarios: (filtros: FiltrosUsuarios) => ['admin', 'usuarios', filtros] as const,
  departamentos: ['departamentos'] as const,
  cadenas: (filtros: FiltrosCadenas) => ['cadenas', filtros] as const,
  cadena: (ref: string) => ['cadena', ref] as const,
  resumenAdmin: ['admin', 'resumen'] as const,
  eventos: (filtros: FiltrosEventos) => ['admin', 'eventos', filtros] as const,
}

/** Usuario con sesión iniciada, o null si no hay sesión. */
export function useYo() {
  return useQuery({
    queryKey: claves.yo,
    queryFn: async (): Promise<Usuario | null> => {
      try {
        return await api.auth.yo()
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      }
    },
    staleTime: Infinity,
  })
}

/** Al entrar o salir se descarta todo lo cacheado del usuario anterior. */
function useCambiarSesion() {
  const queryClient = useQueryClient()
  return (usuario: Usuario | null) => {
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'yo' })
    queryClient.setQueryData(claves.yo, usuario)
  }
}

export function useLogin() {
  const cambiarSesion = useCambiarSesion()
  return useMutation({
    mutationFn: ({ ci, password }: { ci: string; password: string }) =>
      api.auth.login(ci, password),
    onSuccess: cambiarSesion,
  })
}

export function useLogout() {
  const cambiarSesion = useCambiarSesion()
  return useMutation({ mutationFn: api.auth.logout, onSettled: () => cambiarSesion(null) })
}

export function useCambiarPassword() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ actual, nueva }: { actual: string; nueva: string }) =>
      api.auth.cambiarPassword(actual, nueva),
    onSuccess: (usuario) => queryClient.setQueryData(claves.yo, usuario),
  })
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

export function useModificarCadena(ref: string) {
  return useMutation({
    mutationFn: (datos: CadenaModificacion) => api.modificarCadena(ref, datos),
    onSuccess: useAlCambiarCadena(),
  })
}

export function useRevertirModificacion(ref: string) {
  return useMutation({
    mutationFn: (id: number) => api.revertirModificacion(ref, id),
    onSuccess: useAlCambiarCadena(),
  })
}

export function useRegistrarTraspaso(ref: string) {
  return useMutation({
    mutationFn: (datos: TraspasoEntrada) => api.registrarTraspaso(ref, datos),
    onSuccess: useAlCambiarCadena(),
  })
}

export function useResumenAdmin() {
  return useQuery({ queryKey: claves.resumenAdmin, queryFn: api.admin.resumen })
}

export function useEventos(filtros: FiltrosEventos) {
  return useQuery({
    queryKey: claves.eventos(filtros),
    queryFn: () => api.admin.eventos(filtros),
    placeholderData: keepPreviousData,
  })
}

export function useUsuarios(filtros: FiltrosUsuarios) {
  return useQuery({
    queryKey: claves.usuarios(filtros),
    queryFn: () => api.admin.usuarios(filtros),
    placeholderData: keepPreviousData,
  })
}

/** Tras cambiar un usuario: refresca el listado y, si es el propio, la sesión. */
function useAlCambiarUsuario() {
  const queryClient = useQueryClient()
  return (usuario: Usuario) => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'usuarios'] })
    const yo = queryClient.getQueryData<Usuario | null>(claves.yo)
    if (yo?.id === usuario.id) queryClient.setQueryData(claves.yo, usuario)
  }
}

export function useCrearUsuario() {
  return useMutation({
    mutationFn: (datos: UsuarioDatos & { ci: string }) => api.admin.crearUsuario(datos),
    onSuccess: useAlCambiarUsuario(),
  })
}

export function useEditarUsuario() {
  return useMutation({
    mutationFn: ({ id, datos }: { id: number; datos: UsuarioDatos & { activo: boolean } }) =>
      api.admin.editarUsuario(id, datos),
    onSuccess: useAlCambiarUsuario(),
  })
}

export function useResetearPassword() {
  return useMutation({ mutationFn: api.admin.resetearPassword, onSuccess: useAlCambiarUsuario() })
}

/** Borrar o cargar los datos de prueba cambia todo: se refrescan todas las consultas. */
function useAlCambiarDatos() {
  const queryClient = useQueryClient()
  return () => void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'yo' })
}

export function useBorrarDatos() {
  return useMutation({ mutationFn: api.admin.borrarDatos, onSuccess: useAlCambiarDatos() })
}

/**
 * Carga los casos de prueba de a uno (pedidos cortos, para no pasar el tiempo máximo de la
 * función) e informa el avance. Devuelve cuántas cadenas cargó.
 */
export function useCargarDatos(alAvanzar: (cargadas: number, total: number) => void) {
  const alCambiar = useAlCambiarDatos()
  return useMutation({
    mutationFn: async () => {
      let total = 1
      for (let indice = 0; indice < total; indice++) {
        total = (await api.admin.cargarCaso(indice)).cadenas
        alAvanzar(indice + 1, total)
      }
      return { cadenas: total }
    },
    onSettled: alCambiar,
  })
}
