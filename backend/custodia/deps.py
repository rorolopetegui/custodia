"""Dependencias de FastAPI: sesión de base de datos y usuario autenticado."""

from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from .models import TipoUsuario, Usuario
from .seguridad import leer_token

COOKIE_SESION = "custodia_sesion"


def obtener_sesion(request: Request) -> Iterator[Session]:
    with request.app.state.sessionmaker() as session:
        yield session


SesionDep = Annotated[Session, Depends(obtener_sesion)]


def usuario_actual(request: Request, session: SesionDep) -> Usuario:
    """Usuario de la cookie de sesión. 401 si no hay sesión válida."""
    token = request.cookies.get(COOKIE_SESION)
    datos = leer_token(token, request.app.state.settings.secret_key) if token else None
    if datos is not None:
        usuario_id, version = datos
        usuario = session.get(Usuario, usuario_id)
        if usuario is not None and usuario.activo and usuario.version_sesion == version:
            return usuario
    raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sesión no iniciada o vencida")


UsuarioDep = Annotated[Usuario, Depends(usuario_actual)]


def usuario_habilitado(usuario: UsuarioDep) -> Usuario:
    """Usuario que ya reemplazó la contraseña inicial."""
    if usuario.debe_cambiar_password:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Tenés que cambiar la contraseña antes de continuar")
    return usuario


HabilitadoDep = Annotated[Usuario, Depends(usuario_habilitado)]


def requerir_admin(usuario: HabilitadoDep) -> Usuario:
    if usuario.tipo is not TipoUsuario.ADMIN:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Solo los administradores pueden acceder")
    return usuario


AdminDep = Annotated[Usuario, Depends(requerir_admin)]
