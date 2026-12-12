import type { jsPDF as JsPdf } from 'jspdf'

import {
  describirPersona,
  etiquetaRol,
  formatearFecha,
  formatearFechaHora,
  formatearHora,
  nombreCompleto,
  ROLES,
} from '@/lib/formato'
import type { CadenaDetalle, Participante, Traspaso } from '@/lib/types'

// PDF A4 con el diseño del "Registro de Cadena de Custodia de Evidencias Físicas":
// página 1 = registro de escena; luego hojas de continuidad con 3 traspasos cada una y, al final,
// una hoja de derivación por cada recepción en laboratorio (indicios y estudios pedidos).

const ANCHO = 210
const MARGEN = 12
const UTIL = ANCHO - MARGEN * 2
const TINTA: [number, number, number] = [20, 33, 51]
const GRIS: [number, number, number] = [100, 116, 139]
const LINEA: [number, number, number] = [71, 85, 105]
const FONDO: [number, number, number] = [236, 241, 247]
const FILAS_EVIDENCIA = 12
const TRASPASOS_POR_HOJA = 3
// Logos del encabezado: Ministerio del Interior (888 × 248 px) e insignia de Policía Científica
// (360 × 344 px, PNG con transparencia).
const LOGO_MINISTERIO = { url: '/logo-ministerio.jpg', alto: 13, ancho: (13 * 888) / 248 }
const LOGO_CIENTIFICA = { url: '/logo-cientifica.png', alto: 15, ancho: (15 * 360) / 344 }

interface Logos {
  ministerio: string | null
  cientifica: string | null
}

class Lienzo {
  readonly doc: JsPdf
  readonly logos: Logos

  constructor(doc: JsPdf, logos: Logos) {
    this.doc = doc
    this.logos = logos
  }

  texto(
    valor: string | null | undefined,
    x: number,
    y: number,
    opciones: {
      ancho?: number
      tamaño?: number
      negrita?: boolean
      color?: typeof TINTA
      alinear?: 'left' | 'center' | 'right'
      maxLineas?: number
    } = {},
  ) {
    const limpio = (valor ?? '').replace(/[–—]/g, '-').trim()
    if (!limpio) return
    const {
      ancho,
      tamaño = 8,
      negrita = false,
      color = TINTA,
      alinear = 'left',
      maxLineas = 1,
    } = opciones
    this.doc.setFont('helvetica', negrita ? 'bold' : 'normal')
    this.doc.setFontSize(tamaño)
    this.doc.setTextColor(...color)
    let lineas: string[] = ancho ? this.doc.splitTextToSize(limpio, ancho) : [limpio]
    if (lineas.length > maxLineas) {
      lineas = lineas.slice(0, maxLineas)
      lineas[maxLineas - 1] = `${lineas[maxLineas - 1].replace(/.{0,2}$/, '')}…`
    }
    this.doc.text(lineas, x, y, { align: alinear, lineHeightFactor: 1.25 })
  }

  caja(x: number, y: number, ancho: number, alto: number, relleno = false) {
    this.doc.setDrawColor(...LINEA)
    this.doc.setLineWidth(0.25)
    if (relleno) this.doc.setFillColor(...FONDO)
    this.doc.rect(x, y, ancho, alto, relleno ? 'FD' : 'S')
  }

  linea(x1: number, y1: number, x2: number, y2: number) {
    this.doc.setDrawColor(...LINEA)
    this.doc.setLineWidth(0.2)
    this.doc.line(x1, y1, x2, y2)
  }

  /** Barra de título de sección, como en el formulario en papel. */
  barra(titulo: string, y: number, x = MARGEN, ancho = UTIL) {
    this.caja(x, y, ancho, 6, true)
    this.texto(titulo, x + ancho / 2, y + 4.2, { tamaño: 8, negrita: true, alinear: 'center' })
  }

  /** Etiqueta en negrita a la izquierda y valor dentro de un recuadro. */
  campo(
    etiqueta: string,
    valor: string | null | undefined,
    x: number,
    y: number,
    ancho: number,
    anchoEtiqueta: number,
  ) {
    this.texto(etiqueta, x, y + 4.3, { tamaño: 7.5, negrita: true })
    this.caja(x + anchoEtiqueta, y, ancho - anchoEtiqueta, 6.5)
    this.texto(valor, x + anchoEtiqueta + 1.5, y + 4.4, { ancho: ancho - anchoEtiqueta - 3 })
  }

  /** Inserta una firma ajustada al recuadro sin deformarla. */
  firma(datos: string | null, x: number, y: number, ancho: number, alto: number) {
    if (!datos?.startsWith('data:image/png')) return
    try {
      const { width, height } = this.doc.getImageProperties(datos)
      const escala = Math.min(ancho / width, alto / height)
      const w = width * escala
      const h = height * escala
      this.doc.addImage(
        datos,
        'PNG',
        x + (ancho - w) / 2,
        y + (alto - h) / 2,
        w,
        h,
        undefined,
        'FAST',
      )
    } catch {
      // Imagen inválida: se deja el recuadro vacío.
    }
  }
}

/** Descarga un logo y lo devuelve como data URL; si falla, el PDF sale sin esa imagen. */
async function cargarLogo(url: string): Promise<string | null> {
  try {
    const respuesta = await fetch(url)
    if (!respuesta.ok) return null
    const imagen = await respuesta.blob()
    return await new Promise((resolver, rechazar) => {
      const lector = new FileReader()
      lector.onload = () => resolver(lector.result as string)
      lector.onerror = () => rechazar(lector.error)
      lector.readAsDataURL(imagen)
    })
  } catch {
    return null
  }
}

function encabezado(l: Lienzo, titulo: string, cadena: CadenaDetalle) {
  // Logos del Ministerio y de Científica arriba a la izquierda.
  const { ministerio, cientifica } = l.logos
  if (ministerio) {
    const { ancho, alto } = LOGO_MINISTERIO
    l.doc.addImage(ministerio, 'JPEG', MARGEN, 5, ancho, alto, 'ministerio', 'FAST')
  } else {
    l.texto('MINISTERIO DEL INTERIOR', MARGEN, 10, { tamaño: 8, negrita: true, color: GRIS })
    l.texto('Dirección Nacional de Policía Científica', MARGEN, 14, { tamaño: 7.5, color: GRIS })
  }
  if (cientifica) {
    const { ancho, alto } = LOGO_CIENTIFICA
    const x = MARGEN + LOGO_MINISTERIO.ancho + 3
    l.doc.addImage(cientifica, 'PNG', x, 4, ancho, alto, 'cientifica', 'FAST')
  }
  l.texto(titulo, ANCHO / 2, 25, { tamaño: 11, negrita: true, alinear: 'center' })
  // Nº de Referencia (correlativo) destacado, en la esquina superior derecha.
  l.caja(ANCHO - MARGEN - 38, 5, 38, 11)
  l.texto('Nº DE REFERENCIA', ANCHO - MARGEN - 19, 8.5, {
    tamaño: 6,
    negrita: true,
    alinear: 'center',
    color: GRIS,
  })
  l.texto(cadena.nro_referencia, ANCHO - MARGEN - 19, 13.8, {
    tamaño: 11,
    negrita: true,
    alinear: 'center',
  })
}

function pie(l: Lienzo, pagina: number, total: number, generado: string) {
  l.linea(MARGEN, 286, ANCHO - MARGEN, 286)
  l.texto(`Prototipo académico - datos ficticios · Generado ${generado}`, MARGEN, 290, {
    tamaño: 6.5,
    color: GRIS,
  })
  l.texto(`Página ${pagina} de ${total}`, ANCHO - MARGEN, 290, {
    tamaño: 6.5,
    color: GRIS,
    alinear: 'right',
  })
}

/** Filas de participantes en el orden del formulario: una por rol (vacía si falta). */
type FilaParticipante = { rol: string; p: Participante | null }

function filasParticipantes(participantes: Participante[]): FilaParticipante[] {
  const filas = ROLES.flatMap<FilaParticipante>(({ valor }) => {
    const delRol = participantes.filter((p) => p.rol === valor)
    return delRol.length
      ? delRol.map((p) => ({ rol: etiquetaRol(valor), p }))
      : [{ rol: etiquetaRol(valor), p: null }]
  })
  return filas.slice(0, 9)
}

function paginaEscena(l: Lienzo, cadena: CadenaDetalle) {
  encabezado(l, 'REGISTRO DE CADENA DE CUSTODIA DE EVIDENCIAS FÍSICAS', cadena)

  let y = 31
  l.campo('Nº DE CASO', cadena.nro_caso, MARGEN, y, 90, 22)
  l.campo('Nº SGSP', cadena.nro_sgsp, 108, y, 90, 16)
  y += 8
  l.campo('FECHA', formatearFecha(cadena.fecha), MARGEN, y, 48, 13)
  l.campo('HORA', formatearHora(cadena.hora), 63, y, 40, 11)
  l.campo('UNIDAD SOLICITANTE', cadena.unidad_solicitante, 108, y, 90, 33)
  y += 8
  l.campo('DIRECCIÓN', cadena.direccion, MARGEN, y, UTIL, 22)
  y += 8
  // Personas vinculadas: dos por renglón. Entran 4 (2 renglones); el resto se resume.
  l.texto('PERSONAS VINCULADAS', MARGEN, y + 4.3, { tamaño: 7.5, negrita: true })
  const xp = MARGEN + 33
  const anchoP = (ANCHO - MARGEN - xp) / 2
  const personas = cadena.personas.map(describirPersona)
  if (personas.length > 4)
    personas.splice(3, personas.length, `y ${personas.length - 3} persona(s) más`)
  for (let i = 0; i < 4; i++) {
    const px = xp + (i % 2) * anchoP
    const py = y + Math.floor(i / 2) * 6.5
    l.caja(px, py, anchoP, 6.5)
    l.texto(personas[i], px + 1.5, py + 4.4, { ancho: anchoP - 3, tamaño: 7 })
  }
  y += 6.5

  // Participantes
  y += 10
  l.barra('IDENTIFICACIÓN DE PARTICIPANTES EN LA ESCENA', y)
  y += 6
  const cols = [MARGEN, 40, 112, 160, ANCHO - MARGEN]
  const filas = filasParticipantes(cadena.participantes)
  const altoFila = 6.2
  l.caja(MARGEN, y, UTIL, 5.5)
  l.texto('NOMBRE Y APELLIDO', cols[1] + 1.5, y + 3.8, { tamaño: 6.8, negrita: true })
  l.texto('DOCUMENTO IDENTIDAD', cols[2] + 1.5, y + 3.8, { tamaño: 6.8, negrita: true })
  l.texto('FIRMA', (cols[3] + cols[4]) / 2, y + 3.8, {
    tamaño: 6.8,
    negrita: true,
    alinear: 'center',
  })
  y += 5.5
  filas.forEach(({ rol, p }, i) => {
    const fy = y + i * altoFila
    l.caja(MARGEN, fy, UTIL, altoFila)
    cols.slice(1, -1).forEach((x) => l.linea(x, fy, x, fy + altoFila))
    l.texto(rol, MARGEN + 1.5, fy + 4.2, { tamaño: 7.2, negrita: true })
    if (p) {
      l.texto(nombreCompleto(p.grado, p.nombre), cols[1] + 1.5, fy + 4.2, {
        ancho: cols[2] - cols[1] - 3,
      })
      l.texto(p.ci, cols[2] + 1.5, fy + 4.6)
      l.firma(p.firma, cols[3] + 1, fy + 0.5, cols[4] - cols[3] - 2, altoFila - 1)
    }
  })
  y += filas.length * altoFila + 4

  // Evidencias: dos columnas de cantidad + descripción
  l.barra('EVIDENCIAS FÍSICAS O INDICIOS COLECTADOS', y)
  y += 6
  const mitad = MARGEN + UTIL / 2
  const altoEv = 5.2
  l.caja(MARGEN, y, UTIL, 5.5)
  for (const x0 of [MARGEN, mitad]) {
    l.texto('CANT.', x0 + 1.5, y + 3.8, { tamaño: 6.8, negrita: true })
    l.texto('DESCRIPCIÓN', x0 + 13, y + 3.8, { tamaño: 6.8, negrita: true })
  }
  y += 5.5
  for (let i = 0; i < FILAS_EVIDENCIA; i++) {
    const fy = y + i * altoEv
    l.caja(MARGEN, fy, UTIL, altoEv)
    ;[MARGEN + 11, mitad, mitad + 11].forEach((x) => l.linea(x, fy, x, fy + altoEv))
    ;[cadena.evidencias[i * 2], cadena.evidencias[i * 2 + 1]].forEach((e, lado) => {
      if (!e) return
      const x0 = lado === 0 ? MARGEN : mitad
      l.texto(String(e.cantidad), x0 + 5.5, fy + 3.6, { tamaño: 7, alinear: 'center' })
      l.texto(e.descripcion, x0 + 12.5, fy + 3.6, { tamaño: 7, ancho: UTIL / 2 - 14 })
    })
  }
  y += FILAS_EVIDENCIA * altoEv
  const capacidad = FILAS_EVIDENCIA * 2
  if (cadena.evidencias.length > capacidad) {
    l.texto(
      `Continúa en el anexo de evidencias (${cadena.evidencias.length - capacidad} más).`,
      MARGEN,
      y + 3.5,
      {
        tamaño: 6.8,
        color: GRIS,
      },
    )
  }

  // Observaciones
  y += 5
  l.barra('OBSERVACIONES', y)
  l.caja(MARGEN, y + 6, UTIL, 16)
  l.texto(cadena.observaciones, MARGEN + 2, y + 10.5, {
    ancho: UTIL - 4,
    tamaño: 7.5,
    maxLineas: 4,
  })

  // Funcionario de custodia
  y += 25
  l.caja(MARGEN, y, UTIL, 17)
  l.texto('FUNCIONARIO DE CUSTODIA DE LA ESCENA', MARGEN + 2, y + 4.5, {
    tamaño: 7.5,
    negrita: true,
  })
  l.texto(nombreCompleto(cadena.custodio_grado, cadena.custodio_nombre), MARGEN + 2, y + 10, {
    ancho: 82,
  })
  l.texto(cadena.custodio_ci ? `CI ${cadena.custodio_ci}` : '', MARGEN + 2, y + 14.5, {
    color: GRIS,
  })
  l.texto('FIRMA', 108, y + 4.5, { tamaño: 7.5, negrita: true })
  l.firma(cadena.custodio_firma, 100, y + 5.5, 50, 11)
  l.texto('ACLARACIÓN', 156, y + 4.5, { tamaño: 7.5, negrita: true })
  l.texto(cadena.custodio_aclaracion, 156, y + 10, { ancho: 40 })

  // Registro de continuidad
  y += 19
  const hay = cadena.traspasos.length > 0
  l.caja(MARGEN, y, UTIL, 8)
  l.texto('REGISTRO DE CONTINUIDAD:', MARGEN + 2, y + 5.3, { tamaño: 7.5, negrita: true })
  l.texto('SÍ', 88, y + 5.3, { tamaño: 7.5, negrita: true })
  l.caja(94, y + 1.8, 4.5, 4.5)
  l.texto('NO', 104, y + 5.3, { tamaño: 7.5, negrita: true })
  l.caja(111, y + 1.8, 4.5, 4.5)
  l.texto('X', hay ? 96.25 : 113.25, y + 5.2, { tamaño: 8, negrita: true, alinear: 'center' })
  l.texto('CANTIDAD DE PÁGINAS', 140, y + 5.3, { tamaño: 7.5, negrita: true })
  l.caja(176, y + 1.5, 20, 5)
  l.texto(String(cadena.paginas_continuidad), 186, y + 5, { alinear: 'center' })
}

function paginaAnexo(l: Lienzo, cadena: CadenaDetalle, desde: number) {
  encabezado(l, 'ANEXO: EVIDENCIAS FÍSICAS O INDICIOS COLECTADOS', cadena)
  let y = 33
  l.caja(MARGEN, y, UTIL, 5.5, true)
  l.texto('CANT.', MARGEN + 1.5, y + 3.8, { tamaño: 6.8, negrita: true })
  l.texto('DESCRIPCIÓN', MARGEN + 15, y + 3.8, { tamaño: 6.8, negrita: true })
  y += 5.5
  for (const e of cadena.evidencias.slice(desde, desde + 40)) {
    l.caja(MARGEN, y, UTIL, 6)
    l.linea(MARGEN + 13, y, MARGEN + 13, y + 6)
    l.texto(String(e.cantidad), MARGEN + 6.5, y + 4.1, { alinear: 'center' })
    l.texto(e.descripcion, MARGEN + 15, y + 4.1, { ancho: UTIL - 17 })
    y += 6
  }
}

function bloqueTraspaso(l: Lienzo, cadena: CadenaDetalle, t: Traspaso, y: number) {
  const alto = 78
  l.caja(MARGEN, y, UTIL, alto)
  const enLaboratorio = t.tipo === 'laboratorio'
  l.barra(
    `${enLaboratorio ? 'RECEPCIÓN EN LABORATORIO' : 'TRASPASO'} ${t.orden} · ${t.aceptado ? 'EVIDENCIA ACEPTADA' : 'EVIDENCIA RECHAZADA'}`,
    y,
  )

  const fy = y + 8
  l.campo('FECHA', formatearFecha(t.fecha), MARGEN + 2, fy, 44, 11)
  l.campo('HORA', formatearHora(t.hora), MARGEN + 49, fy, 30, 10)
  l.campo('Nº SGSP', cadena.nro_sgsp, MARGEN + 82, fy, 46, 14)
  l.campo('Nº REFERENCIA', cadena.nro_referencia, MARGEN + 131, fy, 53, 24)

  const columnas = [
    {
      titulo: 'FUNCIONARIO QUE ENTREGA',
      x: MARGEN + 2,
      grado: t.entrega_grado,
      nombre: t.entrega_nombre,
      etiquetaDep: 'DEPENDENCIA',
      dep: t.entrega_dependencia,
      acl: t.entrega_aclaracion,
      firma: t.entrega_firma,
    },
    {
      titulo: enLaboratorio ? 'FUNCIONARIO RECEPTOR DEL LABORATORIO' : 'FUNCIONARIO RECEPTOR',
      x: MARGEN + UTIL / 2 + 1,
      grado: t.recibe_grado,
      nombre: t.recibe_nombre,
      etiquetaDep: enLaboratorio ? 'LABORATORIO' : 'DEPENDENCIA',
      dep: t.laboratorio ?? t.recibe_dependencia,
      acl: t.recibe_aclaracion,
      firma: t.recibe_firma,
    },
  ]
  const ancho = UTIL / 2 - 3
  for (const c of columnas) {
    let cy = fy + 10
    l.texto(c.titulo, c.x, cy + 1, { tamaño: 7.5, negrita: true })
    cy += 3
    l.campo('GRADO Y NOMBRE', nombreCompleto(c.grado, c.nombre), c.x, cy, ancho, 26)
    cy += 8
    l.campo(c.etiquetaDep, c.dep, c.x, cy, ancho, 26)
    cy += 8
    l.texto('FIRMA', c.x, cy + 4.3, { tamaño: 7.5, negrita: true })
    l.caja(c.x + 26, cy, ancho - 26, 14)
    l.firma(c.firma, c.x + 27, cy + 1, ancho - 28, 12)
    cy += 16
    l.campo('ACLARACIÓN', c.acl, c.x, cy, ancho, 26)
  }

  const oy = y + alto - 14
  l.texto('OBSERVACIONES', MARGEN + 2, oy + 1, { tamaño: 7.5, negrita: true })
  if (t.indicios.length > 0) {
    const cantidad = t.indicios.reduce((total, x) => total + x.cantidad, 0)
    l.texto(
      `INDICIOS DERIVADOS: ${cantidad} (detalle en la hoja de derivación)`,
      ANCHO - MARGEN - 2,
      oy + 1,
      { tamaño: 7, negrita: true, alinear: 'right' },
    )
  }
  l.caja(MARGEN + 2, oy + 2.5, UTIL - 4, 10)
  l.texto(t.observaciones, MARGEN + 4, oy + 6.5, { ancho: UTIL - 8, tamaño: 7.5, maxLineas: 2 })
}

function hojaContinuidad(
  l: Lienzo,
  cadena: CadenaDetalle,
  traspasos: Traspaso[],
  numeroHoja: number,
) {
  encabezado(l, 'GUÍA DE CUSTODIA DE LOS INDICIOS Y/O EVIDENCIAS', cadena)
  traspasos.forEach((t, i) => bloqueTraspaso(l, cadena, t, 32 + i * 82))
  const y = 279
  l.texto('REGISTRO DE CONTINUIDAD: SÍ', MARGEN, y, { tamaño: 7.5, negrita: true })
  l.texto(
    `NÚMERO DE PÁGINA DE CONTINUIDAD: ${numeroHoja} de ${cadena.paginas_continuidad}`,
    ANCHO - MARGEN,
    y,
    {
      tamaño: 7.5,
      negrita: true,
      alinear: 'right',
    },
  )
}

/** Hoja(s) con los indicios derivados en una recepción en laboratorio y el estudio pedido. */
function hojasDerivacion(l: Lienzo, cadena: CadenaDetalle, t: Traspaso) {
  const cols = [MARGEN, MARGEN + 14, MARGEN + 110, ANCHO - MARGEN]
  const anchoDesc = cols[2] - cols[1] - 3
  const anchoEstudio = cols[3] - cols[2] - 3
  const tamaño = 7.5
  const interlinea = 3.4

  const nuevaHoja = (continua: boolean) => {
    l.doc.addPage()
    encabezado(l, 'DERIVACIÓN DE INDICIOS Y/O EVIDENCIAS AL LABORATORIO', cadena)
    let y = 31
    l.campo('LABORATORIO', t.laboratorio, MARGEN, y, 120, 24)
    l.campo('RECEPCIÓN Nº', String(t.orden), MARGEN + 124, y, UTIL - 124, 24)
    y += 8
    l.campo('FECHA', formatearFecha(t.fecha), MARGEN, y, 48, 13)
    l.campo('HORA', formatearHora(t.hora), MARGEN + 51, y, 32, 11)
    l.campo('Nº SGSP', cadena.nro_sgsp, MARGEN + 86, y, UTIL - 86, 16)
    y += 8
    l.campo(
      'ENTREGA',
      nombreCompleto(t.entrega_grado, t.entrega_nombre),
      MARGEN,
      y,
      UTIL / 2 - 2,
      18,
    )
    l.campo(
      'RECIBE',
      nombreCompleto(t.recibe_grado, t.recibe_nombre),
      MARGEN + UTIL / 2 + 2,
      y,
      UTIL / 2 - 2,
      15,
    )
    y += 10
    l.barra(
      continua ? 'INDICIOS DERIVADOS (CONTINUACIÓN)' : 'INDICIOS DERIVADOS Y ESTUDIOS SOLICITADOS',
      y,
    )
    y += 6
    l.caja(MARGEN, y, UTIL, 5.5)
    l.texto('CANT.', cols[0] + 1.5, y + 3.8, { tamaño: 6.8, negrita: true })
    l.texto('DESCRIPCIÓN DEL INDICIO', cols[1] + 1.5, y + 3.8, { tamaño: 6.8, negrita: true })
    l.texto('ESTUDIO SOLICITADO', cols[2] + 1.5, y + 3.8, { tamaño: 6.8, negrita: true })
    return y + 5.5
  }

  let y = nuevaHoja(false)
  l.doc.setFont('helvetica', 'normal')
  l.doc.setFontSize(tamaño)
  for (const x of t.indicios) {
    const lineasDesc: string[] = l.doc.splitTextToSize(x.descripcion, anchoDesc)
    const lineasEstudio: string[] = x.estudio ? l.doc.splitTextToSize(x.estudio, anchoEstudio) : []
    const lineas = Math.min(Math.max(lineasDesc.length, lineasEstudio.length, 1), 12)
    const alto = lineas * interlinea + 2.6
    if (y + alto > 280) {
      y = nuevaHoja(true)
      l.doc.setFont('helvetica', 'normal')
      l.doc.setFontSize(tamaño)
    }
    l.caja(MARGEN, y, UTIL, alto)
    cols.slice(1, -1).forEach((cx) => l.linea(cx, y, cx, y + alto))
    l.texto(String(x.cantidad), (cols[0] + cols[1]) / 2, y + 4, { tamaño, alinear: 'center' })
    l.texto(x.descripcion, cols[1] + 1.5, y + 4, { tamaño, ancho: anchoDesc, maxLineas: lineas })
    l.texto(x.estudio, cols[2] + 1.5, y + 4, { tamaño, ancho: anchoEstudio, maxLineas: lineas })
    y += alto
  }
}

export async function generarPdf(cadena: CadenaDetalle): Promise<void> {
  // Carga diferida: jsPDF solo se descarga cuando alguien pide un PDF.
  const [{ jsPDF }, ministerio, cientifica] = await Promise.all([
    import('jspdf'),
    cargarLogo(LOGO_MINISTERIO.url),
    cargarLogo(LOGO_CIENTIFICA.url),
  ])
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  doc.setProperties({
    title: `Cadena de custodia ${cadena.nro_referencia}`,
    subject: 'Registro de Cadena de Custodia de Evidencias Físicas',
    creator: 'Cadena de Custodia Digital (prototipo)',
  })
  const l = new Lienzo(doc, { ministerio, cientifica })

  paginaEscena(l, cadena)
  for (let desde = FILAS_EVIDENCIA * 2; desde < cadena.evidencias.length; desde += 40) {
    doc.addPage()
    paginaAnexo(l, cadena, desde)
  }
  for (let i = 0; i < cadena.traspasos.length; i += TRASPASOS_POR_HOJA) {
    doc.addPage()
    hojaContinuidad(
      l,
      cadena,
      cadena.traspasos.slice(i, i + TRASPASOS_POR_HOJA),
      i / TRASPASOS_POR_HOJA + 1,
    )
  }

  for (const t of cadena.traspasos) {
    if (t.indicios.length > 0) hojasDerivacion(l, cadena, t)
  }

  const generado = formatearFechaHora(new Date().toISOString())
  const total = doc.getNumberOfPages()
  for (let pagina = 1; pagina <= total; pagina++) {
    doc.setPage(pagina)
    pie(l, pagina, total, generado)
  }

  doc.save(`cadena-custodia-${cadena.nro_referencia}.pdf`)
}
