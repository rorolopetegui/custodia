"""Reglas de negocio de la cadena de custodia."""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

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
    IndicioDerivado,
    Modificacion,
    Participante,
    PersonaVinculada,
    RolEscena,
    RolPersona,
    TipoEvento,
    TipoTraspaso,
    Traspaso,
    Usuario,
    ahora_utc,
)
from .schemas import CadenaBorrador, CadenaModificacion, TraspasoEntrada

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
        raise ReglaDeNegocioError("La cadena está cerrada: los cambios se registran como modificación")
    _aplicar_escena(cadena, datos)
    _registrar_evento(session, cadena, TipoEvento.BORRADOR_GUARDADO, usuario)


CAMPOS_ESCENA = {
    "nro_caso": "Nº de caso",
    "nro_sgsp": "Nº SGSP",
    "fecha": "Fecha",
    "hora": "Hora",
    "unidad_solicitante": "Unidad solicitante",
    "direccion": "Dirección",
    "observaciones": "Observaciones",
    "custodio_aclaracion": "Aclaración de firma del custodio",
}
"""Campos simples del registro de escena, con su nombre en el formulario."""


def _aplicar_escena(cadena: Cadena, datos: CadenaBorrador) -> None:
    """Reemplaza el registro de escena completo (datos, participantes, personas y evidencias)."""
    for nombre, valor in datos.model_dump(include=set(CAMPOS_ESCENA)).items():
        setattr(cadena, nombre, valor)
    cadena.participantes = [
        Participante(orden=i, **p.model_dump()) for i, p in enumerate(datos.participantes)
    ]
    cadena.personas = [PersonaVinculada(orden=i, **p.model_dump()) for i, p in enumerate(datos.personas)]
    cadena.evidencias = [Evidencia(orden=i, **e.model_dump()) for i, e in enumerate(datos.evidencias)]
    sincronizar_custodio(cadena)
    cadena.actualizado_en = ahora_utc()


def foto_escena(cadena: Cadena) -> dict[str, object]:
    """El registro de escena tal como está, en el formato de CadenaBorrador (JSON)."""
    datos: dict[str, object] = {campo: getattr(cadena, campo) for campo in CAMPOS_ESCENA}
    datos["participantes"] = [
        {"rol": p.rol, "grado": p.grado, "nombre": p.nombre, "ci": p.ci, "firma": p.firma}
        for p in cadena.participantes
    ]
    datos["personas"] = [{"rol": p.rol, "nombre": p.nombre, "ci": p.ci} for p in cadena.personas]
    datos["evidencias"] = [{"cantidad": e.cantidad, "descripcion": e.descripcion} for e in cadena.evidencias]
    return CadenaBorrador.model_validate(datos).model_dump(mode="json")


def _describir_participante(p: dict[str, Any]) -> str:
    nombre = " ".join(filter(None, [p["grado"], p["nombre"]])) or "(sin nombre)"
    return f"{ETIQUETAS_ROL[RolEscena(p['rol'])]}: {nombre}" + (f" · CI {p['ci']}" if p["ci"] else "")


def _describir_persona(p: dict[str, Any]) -> str:
    etiqueta = ETIQUETAS_ROL_PERSONA[RolPersona(p["rol"])]
    return f"{etiqueta}: {p['nombre'] or '(sin nombre)'}" + (f" · CI {p['ci']}" if p["ci"] else "")


def _describir_evidencia(e: dict[str, Any]) -> str:
    return f"{e['cantidad']} · {e['descripcion']}"


def describir_cambios(antes: dict[str, Any], despues: dict[str, Any]) -> list[dict[str, str | None]]:
    """Qué cambió entre dos fotos del registro de escena, campo por campo y fila por fila."""
    cambios: list[dict[str, str | None]] = []

    def anotar(campo: str, valor_antes: object, valor_despues: object) -> None:
        if valor_antes != valor_despues:
            cambios.append(
                {
                    "campo": campo,
                    "antes": None if valor_antes is None else str(valor_antes),
                    "despues": None if valor_despues is None else str(valor_despues),
                }
            )

    for campo, etiqueta in CAMPOS_ESCENA.items():
        anotar(etiqueta, antes[campo], despues[campo])

    listas: list[tuple[str, str, Callable[[dict[str, Any]], str]]] = [
        ("personas", "Persona vinculada", _describir_persona),
        ("participantes", "Participante", _describir_participante),
        ("evidencias", "Evidencia", _describir_evidencia),
    ]
    for clave, etiqueta, describir in listas:
        filas_antes, filas_despues = antes[clave], despues[clave]
        for i in range(max(len(filas_antes), len(filas_despues))):
            fila_antes = filas_antes[i] if i < len(filas_antes) else None
            fila_despues = filas_despues[i] if i < len(filas_despues) else None
            campo = f"{etiqueta} {i + 1}"
            anotar(
                campo,
                describir(fila_antes) if fila_antes else None,
                describir(fila_despues) if fila_despues else None,
            )
            if (
                clave == "participantes"
                and fila_antes
                and fila_despues
                and fila_antes["firma"] != fila_despues["firma"]
            ):
                anotar(
                    f"{campo}: firma",
                    "Firma anterior" if fila_antes["firma"] else "Sin firma",
                    "Firma nueva" if fila_despues["firma"] else "Sin firma",
                )
    return cambios


def _resumen_cambios(cambios: list[dict[str, str | None]]) -> str:
    return ", ".join(dict.fromkeys(str(c["campo"]).split(":")[0] for c in cambios))


def modificar_cadena(
    session: Session, cadena: Cadena, datos: CadenaModificacion, usuario: Usuario | None = None
) -> list[ErrorCampo]:
    """Modifica el registro de escena de una cadena cerrada y deja constancia de quién, qué y por qué.

    Devuelve los errores si el registro modificado no cumple lo necesario para estar cerrado, o si no
    cambió nada. En ese caso la sesión queda con cambios a medio hacer: hay que hacer rollback.
    """
    if cadena.estado is not EstadoCadena.CERRADA:
        raise ReglaDeNegocioError("Solo se modifican así las cadenas cerradas; el borrador se guarda directo")
    antes = foto_escena(cadena)
    _aplicar_escena(cadena, datos)
    cambios = describir_cambios(antes, foto_escena(cadena))
    errores = errores_de_cierre(cadena)
    if not errores and not cambios:
        errores = [ErrorCampo("", "No hay cambios para guardar")]
    if errores:
        return errores
    cadena.modificaciones.append(
        Modificacion(usuario=usuario, motivo=datos.motivo, cambios=cambios, escena_anterior=antes)
    )
    detalle = f"Cambió {_resumen_cambios(cambios)}. Motivo: {datos.motivo}"
    _registrar_evento(session, cadena, TipoEvento.CADENA_MODIFICADA, usuario, _recortar(detalle))
    return []


def revertir_modificacion(
    session: Session, cadena: Cadena, modificacion: Modificacion, usuario: Usuario | None = None
) -> None:
    """Deja el registro de escena como estaba antes de la modificación.

    Solo se puede revertir la última modificación vigente: así nunca se pisan cambios posteriores.
    """
    if modificacion.revertida_en is not None:
        raise ReglaDeNegocioError("Esa modificación ya fue revertida")
    vigentes = [m for m in cadena.modificaciones if m.revertida_en is None]
    if vigentes[-1] is not modificacion:
        raise ReglaDeNegocioError(
            "Solo se puede revertir la última modificación vigente: revertí antes las posteriores"
        )
    _aplicar_escena(cadena, CadenaBorrador.model_validate(modificacion.escena_anterior))
    modificacion.revertida_en = ahora_utc()
    modificacion.revertida_por = usuario
    autor = modificacion.usuario.nombre_completo if modificacion.usuario else "usuario desconocido"
    cuando = modificacion.ocurrido_en.astimezone(ZONA_HORARIA).strftime("%d/%m/%Y %H:%M")
    detalle = f"Revirtió la modificación de {autor} del {cuando} ({_resumen_cambios(modificacion.cambios)})"
    _registrar_evento(session, cadena, TipoEvento.MODIFICACION_REVERTIDA, usuario, _recortar(detalle))


def _recortar(texto: str, largo: int = 300) -> str:
    return texto if len(texto) <= largo else texto[: largo - 1] + "…"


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
    traspaso = Traspaso(
        orden=len(cadena.traspasos) + 1,
        **datos.model_dump(exclude={"indicios"}),
        indicios=[IndicioDerivado(orden=i, **x.model_dump()) for i, x in enumerate(datos.indicios)],
    )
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
    if datos.indicios:
        detalle += f" · {sum(x.cantidad for x in datos.indicios)} indicio(s) derivado(s)"
    _registrar_evento(session, cadena, tipo, usuario, _recortar(detalle))
    return traspaso
