import type {
  CadenaBorrador,
  CadenaDetalle,
  CadenaResumen,
  Departamento,
  ErrorCampo,
  EstadoCadena,
  Evento,
  Pagina,
  ResumenAdmin,
  TipoEvento,
  TraspasoEntrada,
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

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; params?: Params; token?: string } = {},
): Promise<T> {
  const url = new URL(path, window.location.origin)
  for (const [clave, valor] of Object.entries(options.params ?? {})) {
    if (valor !== undefined && valor !== null && valor !== '')
      url.searchParams.set(clave, String(valor))
  }

  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.token) headers.Authorization = `Bearer ${options.token}`

  let respuesta: Response
  try {
    respuesta = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch {
    throw new ApiError(0, 'No se pudo conectar con el servidor. Revisá la conexión.')
  }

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

export const api = {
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
  registrarTraspaso: (ref: string, datos: TraspasoEntrada) =>
    request<CadenaDetalle>(`/api/cadenas/${encodeURIComponent(ref)}/traspasos`, {
      method: 'POST',
      body: datos,
    }),

  admin: {
    verificar: (token: string) => request<void>('/api/admin/sesion', { token }),
    resumen: (token: string) => request<ResumenAdmin>('/api/admin/resumen', { token }),
    eventos: (token: string, filtros: FiltrosEventos) =>
      request<Pagina<Evento>>('/api/admin/eventos', { token, params: { ...filtros } }),
  },
}
