import os
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from custodia.config import Settings, normalizar_url_db
from custodia.db import crear_engine
from custodia.main import create_app
from custodia.models import Base, TipoUsuario, Usuario
from custodia.seguridad import PASSWORD_INICIAL, hashear_password

ADMIN_CI = "11111111"
ROLES = ["fijacion", "fotografo", "planimetrico", "coleccion", "embalaje", "etiquetado", "preservacion"]
PASSWORD = "una-clave-segura"
FIRMA = (
    "data:image/png;base64,"
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
)


@pytest.fixture
def app(tmp_path: Path) -> Iterator[FastAPI]:
    """Usa SQLite temporal, o el Postgres de TEST_DATABASE_URL si está definido."""
    url = os.environ.get("TEST_DATABASE_URL")
    settings = Settings(database_url=normalizar_url_db(url) if url else f"sqlite:///{tmp_path / 'test.db'}")
    yield create_app(settings)
    if url:
        Base.metadata.drop_all(crear_engine(settings.database_url))


def crear_usuario(
    app: FastAPI,
    ci: str,
    tipo: TipoUsuario = TipoUsuario.OFICIAL,
    password: str = PASSWORD_INICIAL,
    debe_cambiar_password: bool = True,
) -> None:
    with app.state.sessionmaker() as session:
        session.add(
            Usuario(
                ci=ci,
                password_hash=hashear_password(password),
                tipo=tipo,
                nombre="Nombre",
                apellido="Apellido",
                debe_cambiar_password=debe_cambiar_password,
            )
        )
        session.commit()


def login(app: FastAPI, ci: str, password: str) -> TestClient:
    cliente = TestClient(app)
    respuesta = cliente.post("/api/auth/login", json={"ci": ci, "password": password})
    assert respuesta.status_code == 200, respuesta.text
    return cliente


@pytest.fixture
def client(app: FastAPI) -> TestClient:
    """Cliente con sesión de un administrador que ya cambió la contraseña."""
    crear_usuario(app, ADMIN_CI, TipoUsuario.ADMIN, PASSWORD, debe_cambiar_password=False)
    return login(app, ADMIN_CI, PASSWORD)


@pytest.fixture
def departamento_id(client: TestClient) -> Callable[[str], int]:
    por_nombre = {d["nombre"]: d["id"] for d in client.get("/api/departamentos").json()}
    return lambda nombre: por_nombre[nombre]


def borrador_completo(**cambios: Any) -> dict[str, Any]:
    datos: dict[str, Any] = {
        "nro_caso": "2026-1234",
        "nro_sgsp": "12345678",
        "fecha": "2026-11-27",
        "hora": "21:30",
        "unidad_solicitante": "URPM",
        "direccion": "Av. Roosevelt 1234, Maldonado",
        "observaciones": "Datos de prueba",
        "custodio_aclaracion": "A. Pérez",
        "participantes": [
            *(
                {"rol": rol, "grado": "Agente", "nombre": "Luis Gómez", "ci": "3456789", "firma": FIRMA}
                for rol in ROLES[:-1]
            ),
            {"rol": "preservacion", "grado": "Cabo", "nombre": "Ana Pérez", "ci": "45678901", "firma": FIRMA},
        ],
        "personas": [
            {"rol": "victima", "nombre": "Persona Ficticia", "ci": "1.234.567-8"},
            {"rol": "testigo", "nombre": "Testigo Ficticio", "ci": "2345678"},
        ],
        "evidencias": [{"cantidad": 1, "descripcion": "Arma blanca tipo cuchillo, mango negro"}],
    }
    datos.update(cambios)
    return datos


def traspaso(**cambios: Any) -> dict[str, Any]:
    datos: dict[str, Any] = {
        "fecha": "2026-11-28",
        "hora": "09:15",
        "entrega_grado": "Cabo",
        "entrega_nombre": "Ana Pérez",
        "entrega_dependencia": "Policía Científica Maldonado",
        "entrega_firma": FIRMA,
        "recibe_grado": "Sargento",
        "recibe_nombre": "Marta Silva",
        "recibe_dependencia": "Depósito de Evidencias",
        "recibe_firma": FIRMA,
        "aceptado": True,
    }
    datos.update(cambios)
    return datos
