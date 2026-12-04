from collections.abc import Callable

from fastapi import FastAPI
from fastapi.testclient import TestClient

from .conftest import crear_usuario, login


def test_borrar_y_cargar_datos_de_prueba(client: TestClient, departamento_id: Callable[[str], int]) -> None:
    client.post("/api/cadenas", json={"departamento_id": departamento_id("Rocha")})

    assert client.post("/api/admin/datos-prueba/cargar").status_code == 409
    assert client.post("/api/admin/datos-prueba/borrar").json() == {"cadenas": 1}
    assert client.get("/api/cadenas").json()["total"] == 0
    assert client.get("/api/admin/eventos").json()["total"] == 0

    assert client.post("/api/admin/datos-prueba/cargar").json() == {"cadenas": 8}
    cadenas = client.get("/api/cadenas").json()
    assert cadenas["total"] == 8
    # El Nº de Referencia vuelve a empezar desde 1.
    assert cadenas["items"][-1]["nro_referencia"] == "B00000001"
    resumen = client.get("/api/admin/resumen").json()
    assert resumen["totales"]["cerradas"] == 6
    assert resumen["totales"]["traspasos"] == 13
    assert sum(d["creadas"] for d in resumen["actividad_diaria"]) == 8
    detalle = client.get("/api/cadenas/A00000004").json()
    assert [t["tipo"] for t in detalle["traspasos"]] == [
        "funcionarios",
        "funcionarios",
        "laboratorio",
        "funcionarios",
    ]
    assert len(detalle["participantes"]) >= 6
    assert client.get("/api/admin/usuarios").json()["total"] == 1


def test_datos_de_prueba_solo_para_admin(app: FastAPI, client: TestClient) -> None:
    crear_usuario(app, "22222222", password="otra-clave-segura", debe_cambiar_password=False)
    oficial = login(app, "22222222", "otra-clave-segura")
    assert oficial.post("/api/admin/datos-prueba/borrar").status_code == 403
    assert oficial.post("/api/admin/datos-prueba/cargar").status_code == 403


def test_carga_de_a_un_caso(client: TestClient) -> None:
    assert client.post("/api/admin/datos-prueba/cargar", params={"indice": 1}).status_code == 409
    for indice in range(8):
        respuesta = client.post("/api/admin/datos-prueba/cargar", params={"indice": indice})
        assert respuesta.json() == {"cadenas": 8}, respuesta.text
    assert client.get("/api/cadenas").json()["total"] == 8
    assert client.post("/api/admin/datos-prueba/cargar", params={"indice": 7}).status_code == 409
    assert client.post("/api/admin/datos-prueba/cargar").status_code == 409
