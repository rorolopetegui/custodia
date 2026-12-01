"""Gestión de usuarios (solo admin): alta, edición, baja lógica y reseteo de contraseña."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..deps import AdminDep, SesionDep, requerir_admin
from ..errors import CamposInvalidosError
from ..models import Departamento, TipoUsuario, Usuario
from ..schemas import Pagina, UsuarioCrear, UsuarioDatos, UsuarioEditar, UsuarioSalida
from ..seguridad import PASSWORD_INICIAL, hashear_password
from ..services import ErrorCampo

router = APIRouter(prefix="/api/admin/usuarios", tags=["usuarios"], dependencies=[Depends(requerir_admin)])


def _obtener(session: Session, usuario_id: int) -> Usuario:
    usuario = session.get(Usuario, usuario_id)
    if usuario is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No existe el usuario")
    return usuario


def _aplicar(session: Session, usuario: Usuario, datos: UsuarioDatos) -> None:
    if datos.departamento_id is not None and session.get(Departamento, datos.departamento_id) is None:
        raise CamposInvalidosError(
            "Datos inválidos", [ErrorCampo("departamento_id", "Departamento inexistente")]
        )
    for campo, valor in datos.model_dump(exclude={"ci", "activo"}).items():
        setattr(usuario, campo, valor)


@router.get("", response_model=Pagina[UsuarioSalida])
def listar_usuarios(
    session: SesionDep,
    q: Annotated[str | None, Query(max_length=60, description="Cédula, nombre o apellido")] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict[str, object]:
    filtros = []
    if q and q.strip():
        texto = q.strip()
        filtros.append(
            or_(
                Usuario.ci.icontains(texto.replace(".", "").replace("-", ""), autoescape=True),
                Usuario.nombre.icontains(texto, autoescape=True),
                Usuario.apellido.icontains(texto, autoescape=True),
            )
        )
    total = session.scalar(select(func.count(Usuario.id)).where(*filtros)) or 0
    items = session.scalars(
        select(Usuario)
        .where(*filtros)
        .order_by(Usuario.activo.desc(), Usuario.apellido, Usuario.nombre)
        .limit(limit)
        .offset(offset)
    ).all()
    return {"items": items, "total": total}


@router.post("", response_model=UsuarioSalida, status_code=status.HTTP_201_CREATED)
def crear_usuario(datos: UsuarioCrear, session: SesionDep) -> Usuario:
    """Crea el usuario con la contraseña inicial; tendrá que cambiarla al entrar."""
    usuario = Usuario(
        ci=datos.ci, password_hash=hashear_password(PASSWORD_INICIAL), debe_cambiar_password=True
    )
    _aplicar(session, usuario, datos)
    session.add(usuario)
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise CamposInvalidosError(
            "Ya existe un usuario con esa cédula",
            [ErrorCampo("ci", "Ya existe un usuario con esa cédula")],
            status.HTTP_409_CONFLICT,
        ) from exc
    session.refresh(usuario)
    return usuario


@router.put("/{usuario_id}", response_model=UsuarioSalida)
def editar_usuario(usuario_id: int, datos: UsuarioEditar, session: SesionDep, admin: AdminDep) -> Usuario:
    usuario = _obtener(session, usuario_id)
    if usuario.id == admin.id:
        # Evita quedarse sin acceso por error: otro admin tiene que hacerlo.
        if not datos.activo:
            raise CamposInvalidosError(
                "Datos inválidos", [ErrorCampo("activo", "No podés desactivar tu propio usuario")]
            )
        if datos.tipo is not TipoUsuario.ADMIN:
            raise CamposInvalidosError(
                "Datos inválidos", [ErrorCampo("tipo", "No podés quitarte el rol de administrador")]
            )
    _aplicar(session, usuario, datos)
    usuario.activo = datos.activo
    session.commit()
    session.refresh(usuario)  # recarga el departamento si cambió
    return usuario


@router.post("/{usuario_id}/resetear-password", response_model=UsuarioSalida)
def resetear_password(usuario_id: int, session: SesionDep) -> Usuario:
    """Vuelve a la contraseña inicial y cierra las sesiones abiertas del usuario."""
    usuario = _obtener(session, usuario_id)
    usuario.password_hash = hashear_password(PASSWORD_INICIAL)
    usuario.debe_cambiar_password = True
    usuario.version_sesion += 1
    session.commit()
    return usuario
