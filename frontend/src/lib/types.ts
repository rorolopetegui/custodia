// Tipos que reflejan los esquemas de la API (backend/custodia/schemas.py).

export type EstadoCadena = 'borrador' | 'cerrada'

export type RolEscena =
  | 'fijacion'
  | 'fotografo'
  | 'planimetrico'
  | 'coleccion'
  | 'embalaje'
  | 'etiquetado'
  | 'preservacion'

export type RolPersona = 'victima' | 'indagado' | 'testigo' | 'denunciante'

export type TipoEvento =
  | 'cadena_creada'
  | 'borrador_guardado'
  | 'cadena_cerrada'
  | 'traspaso_aceptado'
  | 'traspaso_rechazado'
  | 'cadena_modificada'
  | 'modificacion_revertida'

export interface Departamento {
  id: number
  nombre: string
  letra: string
}

export interface Participante {
  rol: RolEscena
  grado: string | null
  nombre: string | null
  ci: string | null
  firma: string | null
}

export interface Persona {
  rol: RolPersona
  nombre: string | null
  ci: string | null
}

export interface Evidencia {
  cantidad: number
  descripcion: string
}

export type TipoTraspaso = 'funcionarios' | 'laboratorio'

/** Indicio o evidencia derivado a un laboratorio, con el estudio que se pide. */
export interface IndicioDerivado {
  cantidad: number
  descripcion: string
  estudio: string | null
}

export interface Traspaso {
  id: number
  orden: number
  tipo: TipoTraspaso
  laboratorio: string | null
  fecha: string
  hora: string
  entrega_grado: string | null
  entrega_nombre: string
  entrega_dependencia: string
  entrega_aclaracion: string | null
  entrega_firma: string
  recibe_grado: string | null
  recibe_nombre: string
  recibe_dependencia: string
  recibe_aclaracion: string | null
  recibe_firma: string
  aceptado: boolean
  observaciones: string | null
  indicios: IndicioDerivado[]
  creado_en: string
}

export interface CadenaResumen {
  nro_referencia: string
  departamento: Departamento
  estado: EstadoCadena
  nro_caso: string | null
  nro_sgsp: string | null
  fecha: string
  hora: string
  direccion: string | null
  cantidad_evidencias: number
  custodio_actual: string | null
  actualizado_en: string
}

export interface CadenaDetalle extends CadenaResumen {
  unidad_solicitante: string | null
  observaciones: string | null
  custodio_grado: string | null
  custodio_nombre: string | null
  custodio_ci: string | null
  custodio_aclaracion: string | null
  custodio_firma: string | null
  participantes: Participante[]
  personas: Persona[]
  evidencias: Evidencia[]
  traspasos: Traspaso[]
  modificaciones: Modificacion[]
  paginas_continuidad: number
  creado_en: string
  cerrado_en: string | null
}

export type CadenaBorrador = Pick<
  CadenaDetalle,
  | 'nro_caso'
  | 'nro_sgsp'
  | 'fecha'
  | 'hora'
  | 'unidad_solicitante'
  | 'direccion'
  | 'observaciones'
  | 'custodio_aclaracion'
  | 'participantes'
  | 'personas'
  | 'evidencias'
>

export type CadenaModificacion = CadenaBorrador & { motivo: string }

export type TraspasoEntrada = Omit<Traspaso, 'id' | 'orden' | 'creado_en'>

export interface Pagina<T> {
  items: T[]
  total: number
}

export type TipoUsuario = 'admin' | 'oficial'

export interface UsuarioResumen {
  ci: string
  nombre: string
  apellido: string
  grado: string | null
}

export interface Usuario extends UsuarioResumen {
  id: number
  tipo: TipoUsuario
  departamento: Departamento | null
  dependencia: string | null
  telefono: string | null
  email: string | null
  activo: boolean
  debe_cambiar_password: boolean
  creado_en: string
}

/** Datos editables de un usuario (alta y edición). */
export interface UsuarioDatos {
  tipo: TipoUsuario
  nombre: string
  apellido: string
  grado: string | null
  departamento_id: number | null
  dependencia: string | null
  telefono: string | null
  email: string | null
}

/** Cambio al registro de escena de una cadena cerrada. */
export interface Modificacion {
  id: number
  ocurrido_en: string
  motivo: string
  cambios: { campo: string; antes: string | null; despues: string | null }[]
  usuario: UsuarioResumen | null
  revertida_en: string | null
  revertida_por: UsuarioResumen | null
}

export interface Evento {
  id: number
  tipo: TipoEvento
  ocurrido_en: string
  detalle: string | null
  nro_referencia: string
  departamento: Departamento
  usuario: UsuarioResumen | null
}

export interface ResumenAdmin {
  totales: {
    cadenas: number
    borradores: number
    cerradas: number
    traspasos: number
    rechazos: number
    evidencias: number
  }
  por_departamento: { departamento: Departamento; borradores: number; cerradas: number }[]
  actividad_diaria: { fecha: string; creadas: number; cerradas: number; traspasos: number }[]
}

export interface ErrorCampo {
  campo: string
  mensaje: string
}
