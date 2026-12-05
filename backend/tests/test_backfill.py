from collections.abc import Callable

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import inspect, text

from custodia.backfill import backfill

from .conftest import FIRMA, borrador_completo, traspaso


def test_backfill_adapta_datos_viejos(
    app: FastAPI, client: TestClient, departamento_id: Callable[[str], int]
) -> None:
    ref = client.post("/api/cadenas", json={"departamento_id": departamento_id("Maldonado")}).json()[
        "nro_referencia"
    ]
    participantes = borrador_completo()["participantes"][:2]
    client.put(f"/api/cadenas/{ref}", json=borrador_completo(participantes=participantes, personas=[]))
    engine = app.state.sessionmaker.kw["bind"]
    # Esquema y datos como antes de diciembre: víctima en columnas, custodio cargado aparte.
    with engine.begin() as conexion:
        conexion.execute(text("ALTER TABLE cadena ADD COLUMN victima_nombre VARCHAR(120)"))
        conexion.execute(text("ALTER TABLE cadena ADD COLUMN victima_ci VARCHAR(8)"))
        conexion.execute(text("UPDATE cadena SET victima_nombre = 'Víctima Vieja', victima_ci = '7654321'"))
        conexion.execute(
            text(
                "UPDATE cadena SET custodio_grado = 'Sargento', custodio_nombre = 'Custodio Viejo', "
                "custodio_ci = '6543210', custodio_firma = :firma"
            ),
            {"firma": FIRMA},
        )

    totales = backfill(engine)
    assert backfill(engine) == {"participantes": 0, "personas": 0, "laboratorios": 0}

    assert totales["participantes"] == 5
    cadena = client.get(f"/api/cadenas/{ref}").json()
    assert [p["rol"] for p in cadena["participantes"]] == [
        "fijacion",
        "fotografo",
        "planimetrico",
        "coleccion",
        "embalaje",
        "etiquetado",
        "preservacion",
    ]
    assert all(p["firma"] for p in cadena["participantes"])
    preservacion = cadena["participantes"][-1]
    assert (preservacion["grado"], preservacion["nombre"], preservacion["ci"]) == (
        "Sargento",
        "Custodio Viejo",
        "6543210",
    )
    assert cadena["personas"][0] == {"rol": "victima", "nombre": "Víctima Vieja", "ci": "7654321"}
    assert all(p["nombre"] and p["ci"] for p in cadena["personas"])
    assert "victima_nombre" not in {c["name"] for c in inspect(engine).get_columns("cadena")}

    assert client.post(f"/api/cadenas/{ref}/cerrar").status_code == 200


def test_backfill_marca_recepciones_en_laboratorio(
    app: FastAPI, client: TestClient, departamento_id: Callable[[str], int]
) -> None:
    ref = client.post("/api/cadenas", json={"departamento_id": departamento_id("Maldonado")}).json()[
        "nro_referencia"
    ]
    client.put(f"/api/cadenas/{ref}", json=borrador_completo())
    client.post(f"/api/cadenas/{ref}/cerrar")
    client.post(
        f"/api/cadenas/{ref}/traspasos",
        json=traspaso(recibe_dependencia="Laboratorio Biológico - Policía Científica"),
    )
    client.post(f"/api/cadenas/{ref}/traspasos", json=traspaso())

    assert backfill(app.state.sessionmaker.kw["bind"])["laboratorios"] == 1

    recepcion, deposito = client.get(f"/api/cadenas/{ref}").json()["traspasos"]
    assert (recepcion["tipo"], recepcion["laboratorio"]) == ("laboratorio", "Laboratorio Biológico")
    assert recepcion["recibe_dependencia"] == "Laboratorio Biológico"
    assert (deposito["tipo"], deposito["laboratorio"]) == ("funcionarios", None)
