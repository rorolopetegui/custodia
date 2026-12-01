from collections.abc import Callable
from pathlib import Path

from fastapi.testclient import TestClient

from custodia.config import Settings, normalizar_url_db
from custodia.main import create_app

from .conftest import borrador_completo, traspaso


def test_normalizar_url_db() -> None:
    assert normalizar_url_db("postgres://u:p@h/db") == "postgresql+psycopg://u:p@h/db"
    assert normalizar_url_db("postgresql://u:p@h/db?sslmode=require") == (
        "postgresql+psycopg://u:p@h/db?sslmode=require"
    )
    assert normalizar_url_db("sqlite:///x.db") == "sqlite:///x.db"


def test_admin_requiere_clave(client: TestClient) -> None:
    assert client.get("/api/admin/resumen").status_code == 401
    assert client.get("/api/admin/resumen", headers={"Authorization": "Bearer otra"}).status_code == 401


def test_admin_sin_configurar(tmp_path: Path) -> None:
    app = create_app(Settings(database_url=f"sqlite:///{tmp_path / 'x.db'}", admin_token=None))
    assert TestClient(app).get("/api/admin/sesion").status_code == 503


def test_sesion_valida(client: TestClient, admin_headers: dict[str, str]) -> None:
    assert client.get("/api/admin/sesion", headers=admin_headers).status_code == 204


def test_resumen_y_eventos(
    client: TestClient, admin_headers: dict[str, str], departamento_id: Callable[[str], int]
) -> None:
    ref = client.post("/api/cadenas", json={"departamento_id": departamento_id("Maldonado")}).json()[
        "nro_referencia"
    ]
    client.post("/api/cadenas", json={"departamento_id": departamento_id("Rocha")})
    client.put(f"/api/cadenas/{ref}", json=borrador_completo())
    client.post(f"/api/cadenas/{ref}/cerrar")
    client.post(f"/api/cadenas/{ref}/traspasos", json=traspaso())
    client.post(f"/api/cadenas/{ref}/traspasos", json=traspaso(aceptado=False, observaciones="Sin precinto"))

    resumen = client.get("/api/admin/resumen", headers=admin_headers).json()
    assert resumen["totales"] == {
        "cadenas": 2,
        "borradores": 1,
        "cerradas": 1,
        "traspasos": 2,
        "rechazos": 1,
        "evidencias": 1,
    }
    maldonado = next(d for d in resumen["por_departamento"] if d["departamento"]["letra"] == "B")
    assert maldonado == {**maldonado, "borradores": 0, "cerradas": 1}
    assert len(resumen["actividad_diaria"]) == 30
    hoy = resumen["actividad_diaria"][-1]
    assert (hoy["creadas"], hoy["cerradas"], hoy["traspasos"]) == (2, 1, 2)

    eventos = client.get("/api/admin/eventos", headers=admin_headers).json()
    assert eventos["total"] == 6  # 2 altas, 1 borrador, 1 cierre, 2 traspasos
    assert [e["tipo"] for e in eventos["items"][:3]] == [
        "traspaso_rechazado",
        "traspaso_aceptado",
        "cadena_cerrada",
    ]
    assert eventos["items"][0]["nro_referencia"] == ref
    assert "rechazó" in eventos["items"][0]["detalle"]

    filtrados = client.get(
        "/api/admin/eventos", headers=admin_headers, params={"tipo": "cadena_creada", "nro_referencia": "C0"}
    ).json()
    assert filtrados["total"] == 1
    assert filtrados["items"][0]["departamento"]["nombre"] == "Rocha"
