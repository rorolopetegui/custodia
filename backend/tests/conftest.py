import os
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from custodia.config import Settings, normalizar_url_db
from custodia.db import crear_engine
from custodia.main import create_app
from custodia.models import Base

ADMIN_TOKEN = "clave-de-prueba"
FIRMA = (
    "data:image/png;base64,"
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
)


@pytest.fixture
def client(tmp_path: Path) -> Iterator[TestClient]:
    """Usa SQLite temporal, o el Postgres de TEST_DATABASE_URL si está definido."""
    url = os.environ.get("TEST_DATABASE_URL")
    settings = Settings(
        database_url=normalizar_url_db(url) if url else f"sqlite:///{tmp_path / 'test.db'}",
        admin_token=ADMIN_TOKEN,
    )
    yield TestClient(create_app(settings))
    if url:
        Base.metadata.drop_all(crear_engine(settings.database_url))


@pytest.fixture
def admin_headers() -> dict[str, str]:
    return {"Authorization": f"Bearer {ADMIN_TOKEN}"}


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
        "victima_nombre": "Persona Ficticia",
        "victima_ci": "1.234.567-8",
        "observaciones": "Datos de prueba",
        "custodio_grado": "Cabo",
        "custodio_nombre": "Ana Pérez",
        "custodio_ci": "45678901",
        "custodio_aclaracion": "A. Pérez",
        "custodio_firma": FIRMA,
        "participantes": [
            {"rol": "fotografo", "grado": "Agente", "nombre": "Luis Gómez", "ci": "3456789", "firma": FIRMA}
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
