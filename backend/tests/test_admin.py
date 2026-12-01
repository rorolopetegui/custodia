from collections.abc import Callable

from fastapi import FastAPI
from fastapi.testclient import TestClient

from custodia.config import normalizar_url_db

from .conftest import PASSWORD, borrador_completo, crear_usuario, login, traspaso


def test_normalizar_url_db() -> None:
    assert normalizar_url_db("postgres://u:p@h/db") == "postgresql+psycopg://u:p@h/db"
    assert normalizar_url_db("postgresql://u:p@h/db?sslmode=require") == (
        "postgresql+psycopg://u:p@h/db?sslmode=require"
    )
    assert normalizar_url_db("sqlite:///x.db") == "sqlite:///x.db"


def test_admin_requiere_sesion_de_administrador(app: FastAPI) -> None:
    assert TestClient(app).get("/api/admin/resumen").status_code == 401
    crear_usuario(app, "22222222", password=PASSWORD, debe_cambiar_password=False)
    oficial = login(app, "22222222", PASSWORD)
    assert oficial.get("/api/admin/resumen").status_code == 403
    assert oficial.get("/api/admin/usuarios").status_code == 403


def test_resumen_y_eventos(client: TestClient, departamento_id: Callable[[str], int]) -> None:
    ref = client.post("/api/cadenas", json={"departamento_id": departamento_id("Maldonado")}).json()[
        "nro_referencia"
    ]
    client.post("/api/cadenas", json={"departamento_id": departamento_id("Rocha")})
    client.put(f"/api/cadenas/{ref}", json=borrador_completo())
    client.post(f"/api/cadenas/{ref}/cerrar")
    client.post(f"/api/cadenas/{ref}/traspasos", json=traspaso())
    client.post(f"/api/cadenas/{ref}/traspasos", json=traspaso(aceptado=False, observaciones="Sin precinto"))

    resumen = client.get("/api/admin/resumen").json()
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

    eventos = client.get("/api/admin/eventos").json()
    assert eventos["total"] == 6  # 2 altas, 1 borrador, 1 cierre, 2 traspasos
    assert [e["tipo"] for e in eventos["items"][:3]] == [
        "traspaso_rechazado",
        "traspaso_aceptado",
        "cadena_cerrada",
    ]
    assert eventos["items"][0]["nro_referencia"] == ref
    assert eventos["items"][0]["usuario"]["ci"] == "11111111"
    assert "rechazó" in eventos["items"][0]["detalle"]

    filtrados = client.get(
        "/api/admin/eventos", params={"tipo": "cadena_creada", "nro_referencia": "C0"}
    ).json()
    assert filtrados["total"] == 1
    assert filtrados["items"][0]["departamento"]["nombre"] == "Rocha"
