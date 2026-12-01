"""Dependencias de FastAPI: sesión de base de datos y acceso de administrador."""

import hmac
from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session


def obtener_sesion(request: Request) -> Iterator[Session]:
    with request.app.state.sessionmaker() as session:
        yield session


SesionDep = Annotated[Session, Depends(obtener_sesion)]


def requerir_admin(request: Request, authorization: Annotated[str | None, Header()] = None) -> None:
    token: str | None = request.app.state.settings.admin_token
    if not token:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "El panel de administración no está configurado (falta ADMIN_TOKEN)",
        )
    esperado = f"Bearer {token}".encode()
    if authorization is None or not hmac.compare_digest(authorization.encode(), esperado):
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Clave de administrador incorrecta",
            headers={"WWW-Authenticate": "Bearer"},
        )
