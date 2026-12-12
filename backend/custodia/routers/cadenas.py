from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status
from sqlalchemy import Select, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload, undefer

from ..deps import HabilitadoDep, SesionDep, usuario_habilitado
from ..errors import CamposInvalidosError, CierreInvalidoError
from ..models import Cadena, Departamento, EstadoCadena, Modificacion, Participante, Traspaso
from ..schemas import (
    CadenaBorrador,
    CadenaCrear,
    CadenaDetalle,
    CadenaModificacion,
    CadenaResumen,
    Pagina,
    TraspasoEntrada,
)
from ..services import (
    cerrar_cadena,
    crear_cadena,
    guardar_borrador,
    modificar_cadena,
    registrar_traspaso,
    revertir_modificacion,
)

router = APIRouter(prefix="/api/cadenas", tags=["cadenas"], dependencies=[Depends(usuario_habilitado)])

NroReferencia = Annotated[
    str, Path(pattern=r"^[A-Za-z]\d{8}$", description="Letra del departamento + 8 dígitos. Ej.: B00000042")
]


def _consulta_detalle(nro_referencia: str) -> Select[tuple[Cadena]]:
    return (
        select(Cadena)
        .where(Cadena.nro_referencia == nro_referencia.upper())
        .options(
            undefer(Cadena.custodio_firma),
            selectinload(Cadena.participantes).undefer(Participante.firma),
            selectinload(Cadena.personas),
            selectinload(Cadena.evidencias),
            selectinload(Cadena.traspasos).undefer(Traspaso.entrega_firma).undefer(Traspaso.recibe_firma),
            selectinload(Cadena.traspasos).selectinload(Traspaso.indicios),
            selectinload(Cadena.modificaciones),
        )
        .execution_options(populate_existing=True)
    )


def _obtener(session: Session, nro_referencia: str) -> Cadena:
    cadena = session.scalars(_consulta_detalle(nro_referencia)).one_or_none()
    if cadena is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"No existe la cadena {nro_referencia}")
    return cadena


@router.get("", response_model=Pagina[CadenaResumen])
def listar_cadenas(
    session: SesionDep,
    q: Annotated[
        str | None, Query(max_length=60, description="Nº de referencia, caso, SGSP o dirección")
    ] = None,
    estado: EstadoCadena | None = None,
    departamento_id: int | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict[str, object]:
    filtros = []
    if q and q.strip():
        texto = q.strip()
        filtros.append(
            or_(
                Cadena.nro_referencia.icontains(texto, autoescape=True),
                Cadena.nro_caso.icontains(texto, autoescape=True),
                Cadena.nro_sgsp.icontains(texto, autoescape=True),
                Cadena.direccion.icontains(texto, autoescape=True),
            )
        )
    if estado is not None:
        filtros.append(Cadena.estado == estado)
    if departamento_id is not None:
        filtros.append(Cadena.departamento_id == departamento_id)

    total = session.scalar(select(func.count(Cadena.id)).where(*filtros)) or 0
    items = session.scalars(
        select(Cadena)
        .where(*filtros)
        .options(selectinload(Cadena.evidencias), selectinload(Cadena.traspasos))
        .order_by(Cadena.correlativo.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return {"items": items, "total": total}


@router.post("", response_model=CadenaDetalle, status_code=status.HTTP_201_CREATED)
def crear(datos: CadenaCrear, session: SesionDep, usuario: HabilitadoDep, response: Response) -> Cadena:
    departamento = session.get(Departamento, datos.departamento_id)
    if departamento is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Departamento inexistente")
    cadena = crear_cadena(session, departamento, usuario)
    session.commit()
    response.headers["Location"] = f"/api/cadenas/{cadena.nro_referencia}"
    return _obtener(session, cadena.nro_referencia)


@router.get("/{nro_referencia}", response_model=CadenaDetalle)
def obtener(nro_referencia: NroReferencia, session: SesionDep) -> Cadena:
    return _obtener(session, nro_referencia)


@router.put("/{nro_referencia}", response_model=CadenaDetalle)
def actualizar_borrador(
    nro_referencia: NroReferencia, datos: CadenaBorrador, session: SesionDep, usuario: HabilitadoDep
) -> Cadena:
    cadena = _obtener(session, nro_referencia)
    guardar_borrador(session, cadena, datos, usuario)
    session.commit()
    return _obtener(session, nro_referencia)


@router.post("/{nro_referencia}/cerrar", response_model=CadenaDetalle)
def cerrar(nro_referencia: NroReferencia, session: SesionDep, usuario: HabilitadoDep) -> Cadena:
    cadena = _obtener(session, nro_referencia)
    errores = cerrar_cadena(session, cadena, usuario)
    if errores:
        raise CierreInvalidoError(errores)
    session.commit()
    return _obtener(session, nro_referencia)


@router.post("/{nro_referencia}/traspasos", response_model=CadenaDetalle, status_code=status.HTTP_201_CREATED)
def agregar_traspaso(
    nro_referencia: NroReferencia, datos: TraspasoEntrada, session: SesionDep, usuario: HabilitadoDep
) -> Cadena:
    cadena = _obtener(session, nro_referencia)
    registrar_traspaso(session, cadena, datos, usuario)
    try:
        session.commit()
    except IntegrityError as exc:
        # Otro traspaso se registró al mismo tiempo sobre la misma cadena (mismo orden).
        session.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Se registró otro traspaso al mismo tiempo. Volvé a intentar."
        ) from exc
    return _obtener(session, nro_referencia)


@router.post(
    "/{nro_referencia}/modificaciones", response_model=CadenaDetalle, status_code=status.HTTP_201_CREATED
)
def modificar(
    nro_referencia: NroReferencia, datos: CadenaModificacion, session: SesionDep, usuario: HabilitadoDep
) -> Cadena:
    """Modifica el registro de escena de una cadena cerrada. Queda registrado quién, qué y por qué."""
    cadena = _obtener(session, nro_referencia)
    errores = modificar_cadena(session, cadena, datos, usuario)
    if errores:
        session.rollback()
        raise CamposInvalidosError("No se puede guardar la modificación", errores)
    session.commit()
    return _obtener(session, nro_referencia)


@router.post("/{nro_referencia}/modificaciones/{modificacion_id}/revertir", response_model=CadenaDetalle)
def revertir(
    nro_referencia: NroReferencia, modificacion_id: int, session: SesionDep, usuario: HabilitadoDep
) -> Cadena:
    """Deja el registro de escena como estaba antes de la modificación (solo la última vigente)."""
    cadena = _obtener(session, nro_referencia)
    modificacion = session.get(Modificacion, modificacion_id)
    if modificacion is None or modificacion.cadena_id != cadena.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No existe esa modificación en la cadena")
    revertir_modificacion(session, cadena, modificacion, usuario)
    session.commit()
    return _obtener(session, nro_referencia)
