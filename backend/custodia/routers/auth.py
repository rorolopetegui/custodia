"""Inicio y cierre de sesión con cédula y contraseña. La sesión viaja en una cookie httpOnly."""

from fastapi import APIRouter, HTTPException, Request, Response, status
from sqlalchemy import select

from ..config import Settings
from ..deps import COOKIE_SESION, SesionDep, UsuarioDep
from ..errors import CamposInvalidosError
from ..models import Usuario
from ..schemas import CambioPasswordEntrada, LoginEntrada, UsuarioSalida
from ..seguridad import (
    DURACION_SESION,
    crear_token,
    gastar_tiempo_de_verificacion,
    hashear_password,
    leer_token,
    verificar_password,
)
from ..services import ErrorCampo

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _abrir_sesion(response: Response, usuario: Usuario, settings: Settings) -> None:
    response.set_cookie(
        COOKIE_SESION,
        crear_token(usuario.id, usuario.version_sesion, settings.secret_key),
        max_age=DURACION_SESION,
        path="/api",
        httponly=True,
        secure=settings.cookie_segura,
        samesite="lax",
    )


@router.post("/login", response_model=UsuarioSalida)
def login(datos: LoginEntrada, session: SesionDep, request: Request, response: Response) -> Usuario:
    usuario = session.scalars(select(Usuario).where(Usuario.ci == datos.ci)).one_or_none()
    if usuario is None:
        gastar_tiempo_de_verificacion(datos.password)
    if usuario is None or not verificar_password(datos.password, usuario.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Cédula o contraseña incorrecta")
    if not usuario.activo:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "El usuario está desactivado. Consultá a un administrador."
        )
    _abrir_sesion(response, usuario, request.app.state.settings)
    return usuario


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(session: SesionDep, request: Request, response: Response) -> None:
    # Además de borrar la cookie, invalida el token (por si quedó copiado en otro lado).
    token = request.cookies.get(COOKIE_SESION)
    datos = leer_token(token, request.app.state.settings.secret_key) if token else None
    if datos is not None:
        usuario = session.get(Usuario, datos[0])
        if usuario is not None and usuario.version_sesion == datos[1]:
            usuario.version_sesion += 1
            session.commit()
    response.delete_cookie(COOKIE_SESION, path="/api")


@router.get("/yo", response_model=UsuarioSalida)
def yo(usuario: UsuarioDep) -> Usuario:
    return usuario


@router.post("/cambiar-password", response_model=UsuarioSalida)
def cambiar_password(
    datos: CambioPasswordEntrada,
    usuario: UsuarioDep,
    session: SesionDep,
    request: Request,
    response: Response,
) -> Usuario:
    if not verificar_password(datos.actual, usuario.password_hash):
        raise CamposInvalidosError(
            "No se pudo cambiar la contraseña", [ErrorCampo("actual", "Contraseña incorrecta")]
        )
    usuario.password_hash = hashear_password(datos.nueva)
    usuario.debe_cambiar_password = False
    usuario.version_sesion += 1  # cierra las demás sesiones abiertas
    session.commit()
    _abrir_sesion(response, usuario, request.app.state.settings)
    return usuario
