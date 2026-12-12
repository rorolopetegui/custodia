from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from custodia.services import formatear_referencia

from .conftest import ROLES, borrador_completo, traspaso


def crear(client: TestClient, departamento_id: int) -> dict:
    respuesta = client.post("/api/cadenas", json={"departamento_id": departamento_id})
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()


def crear_cerrada(client: TestClient, departamento_id: int) -> str:
    ref = crear(client, departamento_id)["nro_referencia"]
    assert client.put(f"/api/cadenas/{ref}", json=borrador_completo()).status_code == 200
    assert client.post(f"/api/cadenas/{ref}/cerrar").status_code == 200
    return ref


def test_formatear_referencia() -> None:
    assert formatear_referencia("B", 42) == "B00000042"
    with pytest.raises(ValueError):
        formatear_referencia("B", 100_000_000)


def test_departamentos_tienen_letras_unicas(client: TestClient) -> None:
    departamentos = client.get("/api/departamentos").json()
    assert len(departamentos) == 19
    assert len({d["letra"] for d in departamentos}) == 19
    assert {"nombre": "Maldonado", "letra": "B"}.items() <= next(
        d for d in departamentos if d["nombre"] == "Maldonado"
    ).items()


def test_correlativo_es_nacional_y_la_letra_es_del_departamento(
    client: TestClient, departamento_id: Callable[[str], int]
) -> None:
    primera = crear(client, departamento_id("Maldonado"))
    segunda = crear(client, departamento_id("Montevideo"))
    tercera = crear(client, departamento_id("Maldonado"))

    assert [primera["nro_referencia"], segunda["nro_referencia"], tercera["nro_referencia"]] == [
        "B00000001",
        "S00000002",
        "B00000003",
    ]
    assert primera["estado"] == "borrador"


def test_crear_con_departamento_inexistente(client: TestClient) -> None:
    assert client.post("/api/cadenas", json={"departamento_id": 999}).status_code == 422


def test_obtener_cadena_inexistente_y_referencia_invalida(client: TestClient) -> None:
    assert client.get("/api/cadenas/B99999999").status_code == 404
    assert client.get("/api/cadenas/no-valida").status_code == 422


def test_guardar_borrador_normaliza_datos(client: TestClient, departamento_id: Callable[[str], int]) -> None:
    ref = crear(client, departamento_id("Maldonado"))["nro_referencia"]
    respuesta = client.put(f"/api/cadenas/{ref.lower()}", json=borrador_completo(nro_caso="  ", nro_sgsp=""))

    assert respuesta.status_code == 200, respuesta.text
    cadena = respuesta.json()
    assert cadena["personas"][0] == {"rol": "victima", "nombre": "Persona Ficticia", "ci": "12345678"}
    assert [p["rol"] for p in cadena["personas"]] == ["victima", "testigo"]
    assert cadena["nro_caso"] is None
    assert cadena["nro_sgsp"] is None
    assert cadena["participantes"][0]["firma"].startswith("data:image/png")
    assert cadena["custodio_actual"] == "Ana Pérez"


def test_errores_de_validacion_en_espanol(client: TestClient, departamento_id: Callable[[str], int]) -> None:
    ref = crear(client, departamento_id("Maldonado"))["nro_referencia"]
    respuesta = client.put(
        f"/api/cadenas/{ref}",
        json=borrador_completo(nro_sgsp="1234", evidencias=[{"cantidad": 0, "descripcion": ""}]),
    )

    assert respuesta.status_code == 422
    errores = {e["campo"]: e["mensaje"] for e in respuesta.json()["errores"]}
    assert errores["nro_sgsp"] == "El Nº SGSP debe tener exactamente 8 dígitos"
    assert errores["evidencias.0.cantidad"] == "Debe ser mayor o igual a 1"
    assert errores["evidencias.0.descripcion"] == "Campo obligatorio"


def test_firma_debe_ser_png(client: TestClient, departamento_id: Callable[[str], int]) -> None:
    ref = crear(client, departamento_id("Maldonado"))["nro_referencia"]
    participantes = borrador_completo()["participantes"]
    participantes[0]["firma"] = "<script>"
    respuesta = client.put(f"/api/cadenas/{ref}", json=borrador_completo(participantes=participantes))
    assert respuesta.status_code == 422


def test_no_se_puede_cerrar_sin_sgsp_ni_evidencias(
    client: TestClient, departamento_id: Callable[[str], int]
) -> None:
    ref = crear(client, departamento_id("Maldonado"))["nro_referencia"]
    client.put(f"/api/cadenas/{ref}", json=borrador_completo(nro_sgsp=None, evidencias=[]))

    respuesta = client.post(f"/api/cadenas/{ref}/cerrar")

    assert respuesta.status_code == 422
    campos = {e["campo"] for e in respuesta.json()["errores"]}
    assert {"nro_sgsp", "evidencias"} <= campos
    assert client.get(f"/api/cadenas/{ref}").json()["estado"] == "borrador"


def test_participante_sin_firma_impide_el_cierre(
    client: TestClient, departamento_id: Callable[[str], int]
) -> None:
    ref = crear(client, departamento_id("Maldonado"))["nro_referencia"]
    participantes = borrador_completo()["participantes"]
    participantes[3] = {"rol": "coleccion", "nombre": "Sin Firma", "ci": "1234567"}
    client.put(f"/api/cadenas/{ref}", json=borrador_completo(participantes=participantes))

    respuesta = client.post(f"/api/cadenas/{ref}/cerrar")

    assert respuesta.status_code == 422
    assert [e["campo"] for e in respuesta.json()["errores"]] == ["participantes.3.firma"]


def test_todas_las_tareas_son_obligatorias(client: TestClient, departamento_id: Callable[[str], int]) -> None:
    ref = crear(client, departamento_id("Maldonado"))["nro_referencia"]
    participantes = [p for p in borrador_completo()["participantes"] if p["rol"] != "planimetrico"]
    client.put(f"/api/cadenas/{ref}", json=borrador_completo(participantes=participantes))

    respuesta = client.post(f"/api/cadenas/{ref}/cerrar")

    assert respuesta.status_code == 422
    assert [(e["campo"], e["mensaje"]) for e in respuesta.json()["errores"]] == [
        ("participantes", "Falta el participante de Planimétrico")
    ]
    assert len(ROLES) == 7


def test_custodio_es_quien_hizo_la_preservacion(
    client: TestClient, departamento_id: Callable[[str], int]
) -> None:
    ref = crear(client, departamento_id("Maldonado"))["nro_referencia"]
    participantes = borrador_completo()["participantes"]
    participantes.append({"rol": "preservacion", "nombre": "Segundo en llegar", "ci": "1234567"})

    cadena = client.put(f"/api/cadenas/{ref}", json=borrador_completo(participantes=participantes)).json()

    assert cadena["custodio_grado"] == "Cabo"
    assert cadena["custodio_nombre"] == "Ana Pérez"
    assert cadena["custodio_ci"] == "45678901"
    assert cadena["custodio_firma"] == participantes[6]["firma"]
    assert cadena["custodio_aclaracion"] == "A. Pérez"


def test_custodio_salta_la_preservacion_vacia(
    client: TestClient, departamento_id: Callable[[str], int]
) -> None:
    ref = crear(client, departamento_id("Maldonado"))["nro_referencia"]
    participantes = borrador_completo()["participantes"]
    participantes.insert(6, {"rol": "preservacion"})

    cadena = client.put(f"/api/cadenas/{ref}", json=borrador_completo(participantes=participantes)).json()

    assert (cadena["custodio_nombre"], cadena["custodio_ci"]) == ("Ana Pérez", "45678901")


def test_sin_preservacion_no_hay_custodio(client: TestClient, departamento_id: Callable[[str], int]) -> None:
    ref = crear(client, departamento_id("Maldonado"))["nro_referencia"]
    participantes = [p for p in borrador_completo()["participantes"] if p["rol"] != "preservacion"]

    cadena = client.put(f"/api/cadenas/{ref}", json=borrador_completo(participantes=participantes)).json()
    assert cadena["custodio_nombre"] is None

    errores = client.post(f"/api/cadenas/{ref}/cerrar").json()["errores"]
    assert [e["mensaje"] for e in errores] == ["Falta el participante de Preservación"]


def test_no_acepta_custodio_aparte(client: TestClient, departamento_id: Callable[[str], int]) -> None:
    ref = crear(client, departamento_id("Maldonado"))["nro_referencia"]
    respuesta = client.put(f"/api/cadenas/{ref}", json=borrador_completo(custodio_nombre="Usuario Logueado"))
    assert respuesta.status_code == 422


def test_cadena_cerrada_es_inmutable(client: TestClient, departamento_id: Callable[[str], int]) -> None:
    ref = crear_cerrada(client, departamento_id("Maldonado"))

    cadena = client.get(f"/api/cadenas/{ref}").json()
    assert cadena["estado"] == "cerrada"
    assert cadena["cerrado_en"] is not None
    assert client.put(f"/api/cadenas/{ref}", json=borrador_completo()).status_code == 409
    assert client.post(f"/api/cadenas/{ref}/cerrar").status_code == 409


def test_traspaso_requiere_cadena_cerrada(client: TestClient, departamento_id: Callable[[str], int]) -> None:
    ref = crear(client, departamento_id("Maldonado"))["nro_referencia"]
    respuesta = client.post(f"/api/cadenas/{ref}/traspasos", json=traspaso())
    assert respuesta.status_code == 409


def test_rechazo_exige_motivo(client: TestClient, departamento_id: Callable[[str], int]) -> None:
    ref = crear_cerrada(client, departamento_id("Maldonado"))
    respuesta = client.post(f"/api/cadenas/{ref}/traspasos", json=traspaso(aceptado=False))
    assert respuesta.status_code == 422


def test_traspasos_actualizan_custodio_y_paginas(
    client: TestClient, departamento_id: Callable[[str], int]
) -> None:
    ref = crear_cerrada(client, departamento_id("Maldonado"))

    client.post(f"/api/cadenas/{ref}/traspasos", json=traspaso())
    client.post(
        f"/api/cadenas/{ref}/traspasos",
        json=traspaso(recibe_nombre="Laboratorio", aceptado=False, observaciones="Embalaje roto"),
    )
    client.post(f"/api/cadenas/{ref}/traspasos", json=traspaso(recibe_nombre="Juan Rodríguez"))
    respuesta = client.post(f"/api/cadenas/{ref}/traspasos", json=traspaso(recibe_nombre="Perito Químico"))

    assert respuesta.status_code == 201
    cadena = respuesta.json()
    assert [t["orden"] for t in cadena["traspasos"]] == [1, 2, 3, 4]
    assert cadena["custodio_actual"] == "Perito Químico"
    assert cadena["paginas_continuidad"] == 2


def test_rechazo_no_cambia_el_custodio(client: TestClient, departamento_id: Callable[[str], int]) -> None:
    ref = crear_cerrada(client, departamento_id("Maldonado"))
    cadena = client.post(
        f"/api/cadenas/{ref}/traspasos",
        json=traspaso(aceptado=False, observaciones="Precinto violado"),
    ).json()
    assert cadena["custodio_actual"] == "Ana Pérez"


def test_listado_con_busqueda_y_filtros(client: TestClient, departamento_id: Callable[[str], int]) -> None:
    cerrada = crear_cerrada(client, departamento_id("Maldonado"))
    borrador = crear(client, departamento_id("Rocha"))["nro_referencia"]

    todas = client.get("/api/cadenas").json()
    assert todas["total"] == 2
    assert [c["nro_referencia"] for c in todas["items"]] == [borrador, cerrada]

    assert client.get("/api/cadenas", params={"estado": "cerrada"}).json()["total"] == 1
    assert (
        client.get("/api/cadenas", params={"departamento_id": departamento_id("Rocha")}).json()["total"] == 1
    )
    assert (
        client.get("/api/cadenas", params={"q": "12345678"}).json()["items"][0]["nro_referencia"] == cerrada
    )
    assert client.get("/api/cadenas", params={"q": "%"}).json()["total"] == 0
    assert "custodio_firma" not in todas["items"][0]


def test_personas_vinculadas_exigen_nombre_y_cedula(
    client: TestClient, departamento_id: Callable[[str], int]
) -> None:
    ref = crear(client, departamento_id("Maldonado"))["nro_referencia"]
    personas = [
        {"rol": "indagado", "nombre": "Sin Cédula"},
        {"rol": "denunciante", "nombre": " ", "ci": "3456789"},
    ]
    assert client.put(f"/api/cadenas/{ref}", json=borrador_completo(personas=personas)).status_code == 200

    respuesta = client.post(f"/api/cadenas/{ref}/cerrar")

    assert respuesta.status_code == 422
    assert [(e["campo"], e["mensaje"]) for e in respuesta.json()["errores"]] == [
        ("personas.0.ci", "Indagado: falta la cédula"),
        ("personas.1.nombre", "Denunciante: falta el nombre completo"),
    ]


def test_personas_vinculadas_son_opcionales(
    client: TestClient, departamento_id: Callable[[str], int]
) -> None:
    ref = crear(client, departamento_id("Maldonado"))["nro_referencia"]
    client.put(f"/api/cadenas/{ref}", json=borrador_completo(personas=[]))
    assert client.post(f"/api/cadenas/{ref}/cerrar").status_code == 200


def test_rol_de_persona_invalido(client: TestClient, departamento_id: Callable[[str], int]) -> None:
    ref = crear(client, departamento_id("Maldonado"))["nro_referencia"]
    personas = [{"rol": "otro", "nombre": "X"}]
    assert client.put(f"/api/cadenas/{ref}", json=borrador_completo(personas=personas)).status_code == 422


def test_recepcion_en_laboratorio(client: TestClient, departamento_id: Callable[[str], int]) -> None:
    ref = crear_cerrada(client, departamento_id("Maldonado"))

    indicios = [
        {"cantidad": 1, "descripcion": "Arma blanca tipo cuchillo", "estudio": "Perfil genético"},
        {"cantidad": 2, "descripcion": "Hisopados de manchas pardo rojizas", "estudio": ""},
    ]
    sin_laboratorio = client.post(
        f"/api/cadenas/{ref}/traspasos", json=traspaso(tipo="laboratorio", indicios=indicios)
    )
    assert sin_laboratorio.status_code == 422

    sin_indicios = client.post(
        f"/api/cadenas/{ref}/traspasos",
        json=traspaso(tipo="laboratorio", laboratorio="Laboratorio Biológico"),
    )
    assert sin_indicios.status_code == 422
    assert "indicios" in sin_indicios.json()["errores"][0]["mensaje"]

    respuesta = client.post(
        f"/api/cadenas/{ref}/traspasos",
        json=traspaso(
            tipo="laboratorio",
            laboratorio="Laboratorio Biológico",
            recibe_dependencia="Laboratorio Biológico",
            recibe_nombre="Ana Rodríguez",
            indicios=indicios,
        ),
    )
    assert respuesta.status_code == 201, respuesta.text
    cadena = respuesta.json()
    recepcion = cadena["traspasos"][0]
    assert (recepcion["tipo"], recepcion["laboratorio"]) == ("laboratorio", "Laboratorio Biológico")
    assert recepcion["indicios"] == [
        {"cantidad": 1, "descripcion": "Arma blanca tipo cuchillo", "estudio": "Perfil genético"},
        {"cantidad": 2, "descripcion": "Hisopados de manchas pardo rojizas", "estudio": None},
    ]
    assert cadena["custodio_actual"] == "Ana Rodríguez"
    evento = client.get("/api/admin/eventos", params={"nro_referencia": ref, "tipo": "traspaso_aceptado"})
    assert "3 indicio(s) derivado(s)" in evento.json()["items"][0]["detalle"]


def test_traspaso_entre_funcionarios_ignora_laboratorio(
    client: TestClient, departamento_id: Callable[[str], int]
) -> None:
    ref = crear_cerrada(client, departamento_id("Maldonado"))
    cadena = client.post(
        f"/api/cadenas/{ref}/traspasos",
        json=traspaso(laboratorio="Laboratorio Químico", indicios=[{"cantidad": 1, "descripcion": "X"}]),
    ).json()
    assert (cadena["traspasos"][0]["tipo"], cadena["traspasos"][0]["laboratorio"]) == ("funcionarios", None)
    assert cadena["traspasos"][0]["indicios"] == []
