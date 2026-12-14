import type { EstadoCadena, RolEscena, RolPersona, TipoEvento, TipoUsuario } from './types'

const ZONA = 'America/Montevideo'

/** Tareas en la escena. Todas son obligatorias; quien hizo la preservación es el funcionario de custodia. */
export const ROLES: { valor: RolEscena; etiqueta: string; ayuda: string }[] = [
  {
    valor: 'fijacion',
    etiqueta: 'Fijación',
    ayuda: 'Encargado del equipo, se hace cargo de la escena',
  },
  { valor: 'fotografo', etiqueta: 'Fotógrafo', ayuda: 'Saca las fotos' },
  { valor: 'planimetrico', etiqueta: 'Planimétrico', ayuda: 'Hace el croquis' },
  { valor: 'coleccion', etiqueta: 'Colección', ayuda: 'Colecta el indicio' },
  { valor: 'embalaje', etiqueta: 'Embalaje', ayuda: 'Guarda (embala) el indicio' },
  {
    valor: 'etiquetado',
    etiqueta: 'Etiquetado',
    ayuda: 'Identifica el indicio con nombre, letra y número',
  },
  {
    valor: 'preservacion',
    etiqueta: 'Preservación',
    ayuda: 'Preserva la escena: el primero que llegó. Es el funcionario de custodia',
  },
]

export const etiquetaRol = (rol: RolEscena) => ROLES.find((r) => r.valor === rol)?.etiqueta ?? rol

/** Personas vinculadas al hecho (no son funcionarios). */
export const ROLES_PERSONA: { valor: RolPersona; etiqueta: string }[] = [
  { valor: 'victima', etiqueta: 'Víctima' },
  { valor: 'indagado', etiqueta: 'Indagado' },
  { valor: 'testigo', etiqueta: 'Testigo del evento' },
  { valor: 'denunciante', etiqueta: 'Denunciante' },
]

export const etiquetaRolPersona = (rol: RolPersona) =>
  ROLES_PERSONA.find((r) => r.valor === rol)?.etiqueta ?? rol

/** "Víctima: Juan Pérez · CI 1234567" */
export const describirPersona = (p: {
  rol: RolPersona
  nombre: string | null
  ci: string | null
}) => `${etiquetaRolPersona(p.rol)}: ${p.nombre ?? ''}${p.ci ? ` · CI ${p.ci}` : ''}`

/** Destinos de derivación del formulario oficial de Policía Científica, en su orden. */
export const LABORATORIOS = [
  'Depósito de Inspección Pericial',
  'Laboratorio Biológico',
  'Laboratorio Químico',
  'Laboratorio de Balística Forense',
  'Departamento de Fotografía Forense',
  'Departamento de Planimetría',
  'Departamento Informático de Identificación Criminal (D.I.I.C.)',
  'Laboratorio de Análisis de Documentos y Marcas Cuestionadas',
  'Laboratorio de Accidentología Vial y Laboral',
  'Laboratorio de Análisis Informático',
]

/** Opción del formulario para un destino que no está en la lista; se especifica a mano. */
export const LABORATORIO_OTRO = 'Otros (especifique)'

export const GRADOS = [
  'Agente',
  'Cabo',
  'Sargento',
  'Suboficial Mayor',
  'Oficial Ayudante',
  'Oficial Principal',
  'Subcomisario',
  'Comisario',
  'Comisario Mayor',
  'Comisario General',
]

export const ESTADOS: Record<EstadoCadena, string> = {
  borrador: 'Borrador',
  cerrada: 'Cerrada',
}

export const EVENTOS: Record<TipoEvento, string> = {
  cadena_creada: 'Cadena creada',
  borrador_guardado: 'Borrador guardado',
  cadena_cerrada: 'Registro de escena cerrado',
  traspaso_aceptado: 'Traspaso aceptado',
  traspaso_rechazado: 'Traspaso rechazado',
  cadena_modificada: 'Registro cerrado modificado',
  modificacion_revertida: 'Modificación revertida',
}

/** "2026-11-27" -> "27/11/2026" (sin pasar por Date, para no correr el día por zona horaria). */
export function formatearFecha(fecha: string | null | undefined): string {
  if (!fecha) return ''
  const [anio, mes, dia] = fecha.split('-')
  return `${dia}/${mes}/${anio}`
}

/** "21:30:00" -> "21:30" */
export const formatearHora = (hora: string | null | undefined) => (hora ? hora.slice(0, 5) : '')

export function formatearFechaHora(iso: string): string {
  return new Intl.DateTimeFormat('es-UY', {
    timeZone: ZONA,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(iso))
}

export function formatearRelativo(iso: string): string {
  const segundos = Math.round((new Date(iso).getTime() - Date.now()) / 1000)
  const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' })
  const unidades: [Intl.RelativeTimeFormatUnit, number][] = [
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ]
  for (const [unidad, tamaño] of unidades) {
    if (Math.abs(segundos) >= tamaño) return rtf.format(Math.round(segundos / tamaño), unidad)
  }
  return 'recién'
}

/** Fecha y hora actuales en Uruguay, en el formato de los inputs date y time. */
export function ahoraEnUruguay(): { fecha: string; hora: string } {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: ZONA,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value]),
  )
  return {
    fecha: `${partes.year}-${partes.month}-${partes.day}`,
    hora: `${partes.hour}:${partes.minute}`,
  }
}

export const nombreCompleto = (
  grado: string | null | undefined,
  nombre: string | null | undefined,
) => [grado, nombre].filter(Boolean).join(' ')

/** Cédula con puntos y guion: "46249759" -> "4.624.975-9". */
export function formatearCi(ci: string): string {
  if (!/^\d{6,8}$/.test(ci)) return ci
  const cuerpo = ci.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${cuerpo}-${ci.slice(-1)}`
}

export const TIPOS_USUARIO: Record<TipoUsuario, string> = {
  admin: 'Administrador',
  oficial: 'Oficial',
}

/** Valor por defecto de la contraseña de usuarios nuevos o reseteados (ver backend). */
export const PASSWORD_INICIAL = 'cambiame123'
