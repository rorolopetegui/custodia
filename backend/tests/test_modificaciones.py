from collections.abc import Callable
from typing import Any

from fastapi import FastAPI
from fastapi.testclient import TestClient

from .conftest import FIRMA, PASSWORD, borrador_completo, crear_usuario, login
from .test_cadenas import crear, crear_cerrada

OTRA_FIRMA = FIRMA.replace("Jggg==", "Jggh==")


def modificar(client: TestClient, ref: str, motivo: str = "Error de tipeo", **cambios: Any) -> Any:
    return client.post(
        f"/api/cadenas/{ref}/modificaciones", json={**borrador_completo(**cambios), "motivo": motivo}
    )


def test_modificar_cadena_cerrada_registra_quien_que_y_por_que(
    app: FastAPI, client: TestClient, departamento_id: Callable[[str], int]
) -> None:
    ref = crear_cerrada(client, departamento_id("Maldonado"))
    crear_usuario(app, "22222222", password=PASSWORD, debe_cambiar_password=False)
    oficial = login(app, "22222222", PASSWORD)

    participantes = borrador_completo()["participantes"]
    participantes[0] = {**participantes[0], "firma": OTRA_FIRMA}
    respuesta = modificar(
        oficial, ref, "La dirección estaba mal", direccion="Av. Gorlero 900", participantes=participantes
    )
    assert respuesta.status_code == 201, respuesta.text
    cadena = respuesta.json()
    assert cadena["estado"] == "cerrada"
    assert cadena["direccion"] == "Av. Gorlero 900"
    [modificacion] = cadena["modificaciones"]
    assert modificacion["motivo"] == "La dirección estaba mal"
    assert modificacion["usuario"]["ci"] == "22222222"
    assert modificacion["revertida_en"] is None
    assert {"campo": "Dirección", "antes": "Av. Roosevelt 1234, Maldonado", "despues": "Av. Gorlero 900"} in (
        modificacion["cambios"]
    )
    assert {"campo": "Participante 1: firma", "antes": "Firma anterior", "despues": "Firma nueva"} in (
        modificacion["cambios"]
    )

    [evento] = client.get("/api/admin/eventos", params={"tipo": "cadena_modificada"}).json()["items"]
    assert evento["usuario"]["ci"] == "22222222"
    assert evento["detalle"] == "Cambió Dirección, Participante 1. Motivo: La dirección estaba mal"


def test_modificacion_exige_motivo_cambios_y_registro_completo(
    client: TestClient, departamento_id: Callable[[str], int]
) -> None:
    ref = crear_cerrada(client, departamento_id("Maldonado"))

    assert modificar(client, ref, motivo="  ").status_code == 422
    sin_cambios = modificar(client, ref)
    assert sin_cambios.status_code == 422
    assert sin_cambios.json()["errores"][0]["mensaje"] == "No hay cambios para guardar"

    incompleta = modificar(client, ref, evidencias=[], direccion="Otra")
    assert incompleta.status_code == 422
    assert any(e["campo"] == "evidencias" for e in incompleta.json()["errores"])
    cadena = client.get(f"/api/cadenas/{ref}").json()
    assert cadena["direccion"] == "Av. Roosevelt 1234, Maldonado"
    assert len(cadena["evidencias"]) == 1
    assert cadena["modificaciones"] == []


def test_borrador_no_se_modifica_por_esta_via(
    client: TestClient, departamento_id: Callable[[str], int]
) -> None:
    ref = crear(client, departamento_id("Maldonado"))["nro_referencia"]
    assert modificar(client, ref).status_code == 409


def test_revertir_vuelve_al_estado_anterior_en_orden(
    client: TestClient, departamento_id: Callable[[str], int]
) -> None:
    ref = crear_cerrada(client, departamento_id("Maldonado"))
    evidencias = [{"cantidad": 3, "descripcion": "Vainas servidas"}]
    primera = modificar(client, ref, direccion="Dirección 1").json()["modificaciones"][0]
    segunda = modificar(client, ref, direccion="Dirección 2", evidencias=evidencias).json()["modificaciones"][
        1
    ]

    # La primera no se puede revertir mientras la segunda siga vigente.
    url = f"/api/cadenas/{ref}/modificaciones"
    assert client.post(f"{url}/{primera['id']}/revertir").status_code == 409

    cadena = client.post(f"{url}/{segunda['id']}/revertir").json()
    assert cadena["direccion"] == "Dirección 1"
    assert cadena["evidencias"] == borrador_completo()["evidencias"]
    assert cadena["modificaciones"][1]["revertida_en"] is not None
    assert cadena["modificaciones"][1]["revertida_por"]["ci"] == "11111111"
    assert client.post(f"{url}/{segunda['id']}/revertir").status_code == 409

    cadena = client.post(f"{url}/{primera['id']}/revertir").json()
    assert cadena["direccion"] == "Av. Roosevelt 1234, Maldonado"
    assert cadena["participantes"][0]["firma"] == FIRMA
    assert cadena["custodio_nombre"] == "Ana Pérez"

    eventos = client.get("/api/admin/eventos", params={"tipo": "modificacion_revertida"}).json()["items"]
    assert len(eventos) == 2
    assert eventos[0]["detalle"].startswith("Revirtió la modificación de Nombre Apellido del ")


def test_revertir_modificacion_de_otra_cadena_es_404(
    client: TestClient, departamento_id: Callable[[str], int]
) -> None:
    ref = crear_cerrada(client, departamento_id("Maldonado"))
    otra = crear_cerrada(client, departamento_id("Maldonado"))
    modificacion = modificar(client, ref, direccion="Otra").json()["modificaciones"][0]
    assert client.post(f"/api/cadenas/{otra}/modificaciones/{modificacion['id']}/revertir").status_code == 404
