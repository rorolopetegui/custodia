"""Reglas de negocio de la cadena de custodia."""

from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import update
from sqlalchemy.orm import Session

from .config import ZONA_HORARIA
from .db import CONTADOR_REFERENCIA
from .models import (
    ETIQUETAS_ROL,
    ETIQUETAS_ROL_PERSONA,
    Cadena,
    Contador,
    Departamento,
    EstadoCadena,
    Evento,
    Evidencia,
    Participante,
    PersonaVinculada,
    RolEscena,
    TipoEvento,
    TipoTraspaso,
    Traspaso,
    Usuario,
    ahora_utc,
)
from .schemas import CadenaBorrador, TraspasoEntrada

CORRELATIVO_MAXIMO = 99_999_999


class ReglaDeNegocioError(Exception):
    """La operación no está permitida en el estado actual de la cadena."""


@dataclass(frozen=True)
class ErrorCampo:
    campo: str
    mensaje: str


def formatear_referencia(letra: str, correlativo: int) -> str:
    """Letra del departamento + 8 dígitos. Ej.: ("B", 42) -> "B00000042"."""
    if not 1 <= correlativo <= CORRELATIVO_MAXIMO:
        raise ValueError(f"Correlativo fuera de rango: {correlativo}")
    return f"{letra}{correlativo:08d}"


def _siguiente_correlativo(session: Session) -> int:
    # UPDATE ... RETURNING es atómico: Postgres bloquea la fila hasta el commit, así que
    # dos altas simultáneas nunca obtienen el mismo número. Si la transacción falla,
    # el incremento se revierte y no quedan huecos.
    return session.execute(
        update(Contador)
        .where(Contador.nombre == CONTADOR_REFERENCIA)
        .values(valor=Contador.valor + 1)
        .returning(Contador.valor)
        .execution_options(synchronize_session=False)
    ).scalar_one()


def _registrar_evento(
    session: Session,
    cadena: Cadena,
    tipo: TipoEvento,
    usuario: Usuario | None,
    detalle: str | None = None,
) -> None:
    session.add(
        Evento(
            tipo=tipo,
            cadena=cadena,
            departamento_id=cadena.departamento_id,
            usuario=usuario,
            detalle=detalle,
        )
    )


def crear_cadena(session: Session, departamento: Departamento, usuario: Usuario | None = None) -> Cadena:
    correlativo = _siguiente_correlativo(session)
    ahora = datetime.now(ZONA_HORARIA)
    cadena = Cadena(
        correlativo=correlativo,
        nro_referencia=formatear_referencia(departamento.letra, correlativo),
        departamento=departamento,
        estado=EstadoCadena.BORRADOR,
        fecha=ahora.date(),
        hora=ahora.time().replace(second=0, microsecond=0),
    )
    session.add(cadena)
    session.flush()
    _registrar_evento(
        session, cadena, TipoEvento.CADENA_CREADA, usuario, f"Departamento {departamento.nombre}"
    )
    return cadena


def guardar_borrador(
    session: Session, cadena: Cadena, datos: CadenaBorrador, usuario: Usuario | None = None
) -> None:
    if cadena.estado is not EstadoCadena.BORRADOR:
        raise ReglaDeNegocioError("La cadena está cerrada y ya no se puede modificar")

    campos = datos.model_dump(exclude={"participantes", "personas", "evidencias"})
    for nombre, valor in campos.items():
        setattr(cadena, nombre, valor)
    cadena.participantes = [
        Participante(orden=i, **p.model_dump()) for i, p in enumerate(datos.participantes)
    ]
    cadena.personas = [PersonaVinculada(orden=i, **p.model_dump()) for i, p in enumerate(datos.personas)]
    cadena.evidencias = [Evidencia(orden=i, **e.model_dump()) for i, e in enumerate(datos.evidencias)]
    sincronizar_custodio(cadena)
    cadena.actualizado_en = ahora_utc()
    _registrar_evento(session, cadena, TipoEvento.BORRADOR_GUARDADO, usuario)


def sincronizar_custodio(cadena: Cadena) -> None:
    """El funcionario de custodia de la escena es quien hizo la preservación.

    Si hay varias filas de preservación, se toma la primera que tenga datos (no una vacía).
    """
    filas = [p for p in cadena.participantes if p.rol is RolEscena.PRESERVACION]
    preservacion = next((p for p in filas if p.nombre or p.ci or p.firma), filas[0] if filas else None)
    cadena.custodio_grado = preservacion.grado if preservacion else None
    cadena.custodio_nombre = preservacion.nombre if preservacion else None
    cadena.custodio_ci = preservacion.ci if preservacion else None
    cadena.custodio_firma = preservacion.firma if preservacion else None


def errores_de_cierre(cadena: Cadena) -> list[ErrorCampo]:
    """Qué falta para poder cerrar el registro de escena. Lista vacía = se puede cerrar."""
    errores: list[ErrorCampo] = []

    def exigir(campo: str, valor: object, mensaje: str) -> None:
        if not valor:
            errores.append(ErrorCampo(campo, mensaje))

    exigir("nro_sgsp", cadena.nro_sgsp, "Falta el Nº SGSP")
    exigir("nro_caso", cadena.nro_caso, "Falta el Nº de caso")
    exigir("direccion", cadena.direccion, "Falta la dirección del hecho")
    exigir("evidencias", cadena.evidencias, "Hay que registrar al menos una evidencia")
    roles_cargados = {p.rol for p in cadena.participantes}
    for rol, etiqueta in ETIQUETAS_ROL.items():
        exigir("participantes", rol in roles_cargados, f"Falta el participante de {etiqueta}")
    for i, participante in enumerate(cadena.participantes):
        campo = f"participantes.{i}"
        exigir(f"{campo}.nombre", participante.nombre, f"Participante {i + 1}: falta el nombre")
        exigir(f"{campo}.ci", participante.ci, f"Participante {i + 1}: falta la cédula")
        exigir(f"{campo}.firma", participante.firma, f"Participante {i + 1}: falta la firma")
    for i, persona in enumerate(cadena.personas):
        campo = f"personas.{i}"
        etiqueta = ETIQUETAS_ROL_PERSONA[persona.rol]
        exigir(f"{campo}.nombre", persona.nombre, f"{etiqueta}: falta el nombre completo")
        exigir(f"{campo}.ci", persona.ci, f"{etiqueta}: falta la cédula")
    return errores


def cerrar_cadena(session: Session, cadena: Cadena, usuario: Usuario | None = None) -> list[ErrorCampo]:
    """Cierra el registro de escena. Devuelve los errores si no se puede cerrar."""
    if cadena.estado is not EstadoCadena.BORRADOR:
        raise ReglaDeNegocioError("La cadena ya está cerrada")
    errores = errores_de_cierre(cadena)
    if errores:
        return errores
    cadena.estado = EstadoCadena.CERRADA
    cadena.cerrado_en = ahora_utc()
    _registrar_evento(session, cadena, TipoEvento.CADENA_CERRADA, usuario, f"Nº SGSP {cadena.nro_sgsp}")
    return []


def registrar_traspaso(
    session: Session, cadena: Cadena, datos: TraspasoEntrada, usuario: Usuario | None = None
) -> Traspaso:
    if cadena.estado is not EstadoCadena.CERRADA:
        raise ReglaDeNegocioError("Hay que cerrar el registro de escena antes de registrar traspasos")
    traspaso = Traspaso(orden=len(cadena.traspasos) + 1, **datos.model_dump())
    cadena.traspasos.append(traspaso)
    cadena.actualizado_en = ahora_utc()

    entrega = " ".join(filter(None, [datos.entrega_grado, datos.entrega_nombre]))
    recibe = " ".join(filter(None, [datos.recibe_grado, datos.recibe_nombre]))
    destino = (
        f"{datos.laboratorio}, recepción en laboratorio"
        if datos.tipo is TipoTraspaso.LABORATORIO
        else datos.recibe_dependencia
    )
    if datos.aceptado:
        tipo, detalle = TipoEvento.TRASPASO_ACEPTADO, f"{entrega} entregó a {recibe} ({destino})"
    else:
        tipo, detalle = TipoEvento.TRASPASO_RECHAZADO, f"{recibe} ({destino}) rechazó la entrega de {entrega}"
    _registrar_evento(session, cadena, tipo, usuario, detalle[:300])
    return traspaso
