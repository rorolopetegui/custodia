"""Panel de administración: métricas y registro de eventos. Solo usuarios admin."""

from collections import Counter
from datetime import datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select

from ..config import ZONA_HORARIA
from ..datos_prueba import borrar_todo, cargar_casos
from ..deps import AdminDep, SesionDep, requerir_admin
from ..models import Cadena, Departamento, EstadoCadena, Evento, Evidencia, TipoEvento, Traspaso
from ..schemas import DatosPruebaSalida, EventoSalida, Pagina, ResumenAdmin

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(requerir_admin)])

DIAS_ACTIVIDAD = 30


@router.get("/resumen", response_model=ResumenAdmin)
def resumen(session: SesionDep) -> dict[str, object]:
    por_estado = dict(
        session.execute(select(Cadena.estado, func.count(Cadena.id)).group_by(Cadena.estado)).all()
    )
    traspasos, rechazos = session.execute(
        select(func.count(Traspaso.id), func.count(Traspaso.id).filter(Traspaso.aceptado.is_(False)))
    ).one()
    evidencias = session.scalar(select(func.coalesce(func.sum(Evidencia.cantidad), 0))) or 0

    conteos = session.execute(
        select(Cadena.departamento_id, Cadena.estado, func.count(Cadena.id)).group_by(
            Cadena.departamento_id, Cadena.estado
        )
    ).all()
    por_departamento = {
        d.id: {"departamento": d, "borradores": 0, "cerradas": 0}
        for d in session.scalars(select(Departamento).order_by(Departamento.nombre))
    }
    for departamento_id, estado, cantidad in conteos:
        clave = "borradores" if estado is EstadoCadena.BORRADOR else "cerradas"
        por_departamento[departamento_id][clave] = cantidad

    return {
        "totales": {
            "cadenas": sum(por_estado.values()),
            "borradores": por_estado.get(EstadoCadena.BORRADOR, 0),
            "cerradas": por_estado.get(EstadoCadena.CERRADA, 0),
            "traspasos": traspasos,
            "rechazos": rechazos,
            "evidencias": evidencias,
        },
        "por_departamento": list(por_departamento.values()),
        "actividad_diaria": _actividad_diaria(session),
    }


def _actividad_diaria(session: SesionDep) -> list[dict[str, object]]:
    hoy = datetime.now(ZONA_HORARIA).date()
    desde = hoy - timedelta(days=DIAS_ACTIVIDAD - 1)
    inicio = datetime.combine(desde, datetime.min.time(), tzinfo=ZONA_HORARIA)
    filas = session.execute(
        select(Evento.tipo, Evento.ocurrido_en).where(
            Evento.ocurrido_en >= inicio,
            Evento.tipo != TipoEvento.BORRADOR_GUARDADO,
        )
    )

    conteo: Counter[tuple[object, str]] = Counter()
    for tipo, ocurrido_en in filas:
        dia = ocurrido_en.astimezone(ZONA_HORARIA).date()
        clave = {
            TipoEvento.CADENA_CREADA: "creadas",
            TipoEvento.CADENA_CERRADA: "cerradas",
        }.get(tipo, "traspasos")
        conteo[(dia, clave)] += 1

    return [
        {
            "fecha": dia,
            "creadas": conteo[(dia, "creadas")],
            "cerradas": conteo[(dia, "cerradas")],
            "traspasos": conteo[(dia, "traspasos")],
        }
        for dia in (desde + timedelta(days=i) for i in range(DIAS_ACTIVIDAD))
    ]


@router.get("/eventos", response_model=Pagina[EventoSalida])
def listar_eventos(
    session: SesionDep,
    tipo: TipoEvento | None = None,
    departamento_id: int | None = None,
    nro_referencia: Annotated[str | None, Query(max_length=9)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict[str, object]:
    filtros = []
    if tipo is not None:
        filtros.append(Evento.tipo == tipo)
    if departamento_id is not None:
        filtros.append(Evento.departamento_id == departamento_id)
    if nro_referencia:
        filtros.append(
            Evento.cadena.has(Cadena.nro_referencia.icontains(nro_referencia.strip(), autoescape=True))
        )

    total = session.scalar(select(func.count(Evento.id)).where(*filtros)) or 0
    items = session.scalars(
        select(Evento)
        .where(*filtros)
        .order_by(Evento.ocurrido_en.desc(), Evento.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return {"items": items, "total": total}


@router.post("/datos-prueba/borrar", response_model=DatosPruebaSalida)
def borrar_datos(session: SesionDep) -> dict[str, int]:
    """Deja el sistema vacío para usarlo desde cero (los usuarios se mantienen)."""
    cadenas = borrar_todo(session)
    session.commit()
    return {"cadenas": cadenas}


@router.post("/datos-prueba/cargar", response_model=DatosPruebaSalida)
def cargar_datos(
    session: SesionDep,
    usuario: AdminDep,
    indice: Annotated[int | None, Query(ge=0, description="Cargar solo este caso (en orden)")] = None,
) -> dict[str, int]:
    """Carga los casos de prueba con el sistema vacío: todos juntos o de a uno, con `indice`.

    `cadenas` es el total de casos de prueba, para que el cliente sepa cuántos pedidos hacer.
    """
    total = cargar_casos(session, usuario, indice)
    session.commit()
    return {"cadenas": total}
