import type {
  CadenaBorrador,
  CadenaDetalle,
  CadenaModificacion,
  CadenaResumen,
  Departamento,
  ErrorCampo,
  EstadoCadena,
  Evento,
  Pagina,
  ResumenAdmin,
  TipoEvento,
  TraspasoEntrada,
  Usuario,
  UsuarioDatos,
} from './types'

export class ApiError extends Error {
  readonly status: number
  readonly errores: ErrorCampo[]

  constructor(status: number, mensaje: string, errores: ErrorCampo[] = []) {
    super(mensaje)
    this.name = 'ApiError'
    this.status = status
    this.errores = errores
  }
}

type Params = Record<string, string | number | undefined | null>

let alPerderSesion: (() => void) | null = null

/** Se llama cuando la API responde 401 (sesión vencida o cerrada en otro lado). */
export function configurarAlPerderSesion(callback: () => void) {
  alPerderSesion = callback
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; params?: Params } = {},
): Promise<T> {
  const url = new URL(path, window.location.origin)
  for (const [clave, valor] of Object.entries(options.params ?? {})) {
    if (valor !== undefined && valor !== null && valor !== '')
      url.searchParams.set(clave, String(valor))
  }

  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'

  let respuesta: Response
  try {
    respuesta = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'same-origin',
    })
  } catch {
    throw new ApiError(0, 'No se pudo conectar con el servidor. Revisá la conexión.')
  }

  if (respuesta.status === 401 && !path.startsWith('/api/auth/')) alPerderSesion?.()
  if (respuesta.status === 204) return undefined as T
  const datos: unknown = await respuesta.json().catch(() => null)
  if (!respuesta.ok) {
    const cuerpo = (datos ?? {}) as { detail?: unknown; errores?: ErrorCampo[] }
    const mensaje =
      typeof cuerpo.detail === 'string' ? cuerpo.detail : `Error inesperado (${respuesta.status})`
    throw new ApiError(respuesta.status, mensaje, cuerpo.errores ?? [])
  }
  return datos as T
}

export interface FiltrosCadenas {
  q?: string
  estado?: EstadoCadena | ''
  departamento_id?: number | ''
  limit?: number
  offset?: number
}

export interface FiltrosEventos {
  tipo?: TipoEvento | ''
  departamento_id?: number | ''
  nro_referencia?: string
  limit?: number
  offset?: number
}

export interface FiltrosUsuarios {
  q?: string
  limit?: number
  offset?: number
}

export const api = {
  auth: {
    yo: () => request<Usuario>('/api/auth/yo'),
    login: (ci: string, password: string) =>
      request<Usuario>('/api/auth/login', { method: 'POST', body: { ci, password } }),
    logout: () => request<void>('/api/auth/logout', { method: 'POST' }),
    cambiarPassword: (actual: string, nueva: string) =>
      request<Usuario>('/api/auth/cambiar-password', { method: 'POST', body: { actual, nueva } }),
  },

  departamentos: () => request<Departamento[]>('/api/departamentos'),

  cadenas: (filtros: FiltrosCadenas) =>
    request<Pagina<CadenaResumen>>('/api/cadenas', { params: { ...filtros } }),
  cadena: (ref: string) => request<CadenaDetalle>(`/api/cadenas/${encodeURIComponent(ref)}`),
  crearCadena: (departamento_id: number) =>
    request<CadenaDetalle>('/api/cadenas', { method: 'POST', body: { departamento_id } }),
  guardarBorrador: (ref: string, datos: CadenaBorrador) =>
    request<CadenaDetalle>(`/api/cadenas/${encodeURIComponent(ref)}`, {
      method: 'PUT',
      body: datos,
    }),
  cerrarCadena: (ref: string) =>
    request<CadenaDetalle>(`/api/cadenas/${encodeURIComponent(ref)}/cerrar`, { method: 'POST' }),
  modificarCadena: (ref: string, datos: CadenaModificacion) =>
    request<CadenaDetalle>(`/api/cadenas/${encodeURIComponent(ref)}/modificaciones`, {
      method: 'POST',
      body: datos,
    }),
  revertirModificacion: (ref: string, id: number) =>
    request<CadenaDetalle>(
      `/api/cadenas/${encodeURIComponent(ref)}/modificaciones/${id}/revertir`,
      { method: 'POST' },
    ),
  registrarTraspaso: (ref: string, datos: TraspasoEntrada) =>
    request<CadenaDetalle>(`/api/cadenas/${encodeURIComponent(ref)}/traspasos`, {
      method: 'POST',
      body: datos,
    }),

  admin: {
    resumen: () => request<ResumenAdmin>('/api/admin/resumen'),
    eventos: (filtros: FiltrosEventos) =>
      request<Pagina<Evento>>('/api/admin/eventos', { params: { ...filtros } }),
    usuarios: (filtros: FiltrosUsuarios) =>
      request<Pagina<Usuario>>('/api/admin/usuarios', { params: { ...filtros } }),
    crearUsuario: (datos: UsuarioDatos & { ci: string }) =>
      request<Usuario>('/api/admin/usuarios', { method: 'POST', body: datos }),
    editarUsuario: (id: number, datos: UsuarioDatos & { activo: boolean }) =>
      request<Usuario>(`/api/admin/usuarios/${id}`, { method: 'PUT', body: datos }),
    resetearPassword: (id: number) =>
      request<Usuario>(`/api/admin/usuarios/${id}/resetear-password`, { method: 'POST' }),
    borrarDatos: () =>
      request<{ cadenas: number }>('/api/admin/datos-prueba/borrar', { method: 'POST' }),
    /** Carga un caso de prueba; responde el total de casos. */
    cargarCaso: (indice: number) =>
      request<{ cadenas: number }>('/api/admin/datos-prueba/cargar', {
        method: 'POST',
        params: { indice },
      }),
  },
}
