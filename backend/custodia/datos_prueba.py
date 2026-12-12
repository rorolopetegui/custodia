"""Datos de prueba del prototipo: borrar todo y cargar los casos de `datos_prueba.json`.

Los casos se cargan con las mismas reglas que usa la API (alta, borrador, cierre y traspasos) y sus
fechas se corren para que el más reciente quede en el día de hoy. Los usuarios no se tocan.

Para regenerar el JSON desde una base: `python -m custodia.datos_prueba exportar` desde backend/.
"""

import json
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session, selectinload, undefer

from .config import ZONA_HORARIA, Settings
from .db import CONTADOR_REFERENCIA, crear_engine, inicializar
from .models import (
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
    TipoEvento,
    Traspaso,
    Usuario,
)
from .schemas import CadenaBorrador, EvidenciaEntrada, ParticipanteEntrada, PersonaEntrada, TraspasoEntrada
from .services import ReglaDeNegocioError, cerrar_cadena, crear_cadena, guardar_borrador, registrar_traspaso

ARCHIVO = Path(__file__).with_name("datos_prueba.json")


def borrar_todo(session: Session) -> int:
    """Borra cadenas, traspasos, evidencias y eventos, y reinicia el Nº de Referencia.

    Devuelve cuántas cadenas había. Los usuarios y los departamentos se mantienen.
    """
    cantidad = session.scalar(select(func.count(Cadena.id))) or 0
    modelos = (Evento, Modificacion, IndicioDerivado, Traspaso, Evidencia, Participante, PersonaVinculada)
    for modelo in (*modelos, Cadena):
        session.execute(delete(modelo))
    session.execute(update(Contador).where(Contador.nombre == CONTADOR_REFERENCIA).values(valor=0))
    return cantidad


def _casos() -> list[dict[str, Any]]:
    return json.loads(ARCHIVO.read_text(encoding="utf-8"))


def _corrimiento(casos: list[dict[str, Any]]) -> timedelta:
    """Días a sumar para que el caso más reciente quede hoy (las horas se mantienen)."""
    momentos = [
        datetime.fromisoformat(m)
        for caso in casos
        for m in [caso["creado_en"], caso["cerrado_en"], *(t["creado_en"] for t in caso["traspasos"])]
        if m
    ]
    ultimo = max(momentos).astimezone(ZONA_HORARIA).date()
    return timedelta(days=(datetime.now(ZONA_HORARIA).date() - ultimo).days)


def cargar_casos(session: Session, usuario: Usuario | None = None, indice: int | None = None) -> int:
    """Carga los casos de prueba y devuelve cuántos hay en total.

    Sin `indice` carga todos en una base sin cadenas. Con `indice` carga solo ese caso, para hacerlo
    en pedidos cortos y en orden: el caso N se carga cuando ya hay exactamente N cadenas.
    """
    casos = _casos()
    existentes = session.scalar(select(func.count(Cadena.id))) or 0
    if indice is None and existentes:
        raise ReglaDeNegocioError("Ya hay cadenas cargadas: borrá los datos antes de cargar los de prueba")
    if indice is not None and existentes != indice:
        raise ReglaDeNegocioError(
            "Ya hay cadenas cargadas: borrá los datos antes de cargar los de prueba"
            if indice == 0
            else "Las cadenas cambiaron durante la carga: borrá los datos y volvé a cargarlos"
        )
    corrimiento = _corrimiento(casos)
    ahora = datetime.now(ZONA_HORARIA)

    def correr(valor: str) -> datetime:
        return min(datetime.fromisoformat(valor) + corrimiento, ahora)

    departamentos = {d.nombre: d for d in session.scalars(select(Departamento))}
    for caso in casos if indice is None else casos[indice : indice + 1]:
        cadena = crear_cadena(session, departamentos[caso["departamento"]], usuario)
        borrador = CadenaBorrador.model_validate(caso["borrador"])
        borrador.fecha = date.fromisoformat(caso["borrador"]["fecha"]) + corrimiento
        guardar_borrador(session, cadena, borrador, usuario)

        momentos = [correr(caso["creado_en"])] * 2  # alta y guardado del borrador
        if caso["estado"] == EstadoCadena.CERRADA:
            if errores := cerrar_cadena(session, cadena, usuario):
                raise ReglaDeNegocioError(f"El caso {caso['nro_referencia']} no cierra: {errores[0].mensaje}")
            cadena.cerrado_en = correr(caso["cerrado_en"])
            momentos.append(cadena.cerrado_en)
        for datos in caso["traspasos"]:
            entrada = TraspasoEntrada.model_validate(datos["entrada"])
            entrada.fecha += corrimiento
            traspaso = registrar_traspaso(session, cadena, entrada, usuario)
            traspaso.creado_en = correr(datos["creado_en"])
            momentos.append(traspaso.creado_en)

        cadena.creado_en = momentos[0]
        cadena.actualizado_en = max(momentos)
        session.flush()
        eventos = session.scalars(
            select(Evento).where(Evento.cadena_id == cadena.id).order_by(Evento.id)
        ).all()
        for evento, momento in zip(eventos, momentos, strict=True):
            evento.ocurrido_en = momento
            if evento.tipo is TipoEvento.BORRADOR_GUARDADO:
                evento.ocurrido_en = momento + timedelta(minutes=20)
    return len(casos)


def exportar(session: Session) -> list[dict[str, Any]]:
    cadenas = session.scalars(
        select(Cadena)
        .options(
            undefer(Cadena.custodio_firma),
            selectinload(Cadena.participantes).undefer(Participante.firma),
            selectinload(Cadena.personas),
            selectinload(Cadena.evidencias),
            selectinload(Cadena.traspasos).undefer(Traspaso.entrega_firma).undefer(Traspaso.recibe_firma),
        )
        .order_by(Cadena.correlativo)
    ).all()
    campos_borrador = set(CadenaBorrador.model_fields)
    campos_traspaso = set(TraspasoEntrada.model_fields)

    def filas(objetos: list[Any], esquema: type) -> list[dict[str, Any]]:
        return [{c: getattr(o, c) for c in esquema.model_fields} for o in objetos]

    casos = []
    for c in cadenas:
        datos = {campo: getattr(c, campo) for campo in campos_borrador}
        datos["participantes"] = filas(c.participantes, ParticipanteEntrada)
        datos["personas"] = filas(c.personas, PersonaEntrada)
        datos["evidencias"] = filas(c.evidencias, EvidenciaEntrada)
        casos.append(
            {
                "nro_referencia": c.nro_referencia,
                "departamento": c.departamento.nombre,
                "estado": c.estado.value,
                "creado_en": c.creado_en.isoformat(),
                "cerrado_en": c.cerrado_en.isoformat() if c.cerrado_en else None,
                "borrador": CadenaBorrador.model_validate(datos).model_dump(mode="json"),
                "traspasos": [
                    {
                        "creado_en": t.creado_en.isoformat(),
                        "entrada": TraspasoEntrada.model_validate(
                            {campo: getattr(t, campo) for campo in campos_traspaso}
                        ).model_dump(mode="json"),
                    }
                    for t in c.traspasos
                ],
            }
        )
    return casos


def main() -> None:
    engine = crear_engine(Settings.desde_entorno().database_url)
    inicializar(engine)
    with Session(engine) as session:
        if sys.argv[1:] == ["exportar"]:
            texto = json.dumps(exportar(session), ensure_ascii=False, indent=1)
            ARCHIVO.write_text(texto + "\n", encoding="utf-8")
            print(f"Exportado a {ARCHIVO}")
        elif sys.argv[1:] == ["borrar"]:
            print(f"Cadenas borradas: {borrar_todo(session)}")
            session.commit()
        elif sys.argv[1:] == ["cargar"]:
            print(f"Cadenas cargadas: {cargar_casos(session)}")
            session.commit()
        else:
            print("Uso: python -m custodia.datos_prueba exportar|borrar|cargar")


if __name__ == "__main__":
    main()
