from fastapi import FastAPI
from fastapi.testclient import TestClient

from custodia.seguridad import PASSWORD_INICIAL, crear_token, leer_token

from .conftest import PASSWORD, crear_usuario, login


def nuevo_usuario(**cambios: object) -> dict[str, object]:
    datos: dict[str, object] = {
        "ci": "4.567.890-1",
        "tipo": "oficial",
        "nombre": "Marta",
        "apellido": "Silva",
        "grado": "Sargento",
        "dependencia": "Policía Científica Rocha",
        "telefono": "099 123 456",
        "email": "Marta.Silva@Ejemplo.uy",
    }
    datos.update(cambios)
    return datos


def test_token_firmado_y_con_vencimiento() -> None:
    token = crear_token(7, 3, "secreto")
    assert leer_token(token, "secreto") == (7, 3)
    assert leer_token(token, "otro-secreto") is None
    assert leer_token(token[:-2] + "xx", "secreto") is None
    assert leer_token(crear_token(7, 3, "secreto", duracion=-1), "secreto") is None
    assert leer_token("basura", "secreto") is None


def test_endpoints_requieren_sesion(app: FastAPI) -> None:
    anonimo = TestClient(app)
    assert anonimo.get("/api/cadenas").status_code == 401
    assert anonimo.get("/api/departamentos").status_code == 401
    assert anonimo.get("/api/auth/yo").status_code == 401
    assert anonimo.get("/api/salud").status_code == 200


def test_login_incorrecto(app: FastAPI) -> None:
    crear_usuario(app, "33333333")
    cliente = TestClient(app)
    for ci, password in [("33333333", "otra"), ("99999999", PASSWORD_INICIAL)]:
        respuesta = cliente.post("/api/auth/login", json={"ci": ci, "password": password})
        assert respuesta.status_code == 401
        assert respuesta.json()["detail"] == "Cédula o contraseña incorrecta"


def test_primer_ingreso_obliga_a_cambiar_la_contrasena(app: FastAPI) -> None:
    crear_usuario(app, "33333333")
    cliente = login(app, "3.333.333-3", PASSWORD_INICIAL)
    assert cliente.get("/api/auth/yo").json()["debe_cambiar_password"] is True
    assert cliente.get("/api/cadenas").status_code == 403

    errores = cliente.post(
        "/api/auth/cambiar-password", json={"actual": PASSWORD_INICIAL, "nueva": PASSWORD_INICIAL}
    ).json()["errores"]
    assert "contraseña inicial" in errores[0]["mensaje"]
    errores = cliente.post("/api/auth/cambiar-password", json={"actual": "mal", "nueva": PASSWORD}).json()[
        "errores"
    ]
    assert errores == [{"campo": "actual", "mensaje": "Contraseña incorrecta"}]

    respuesta = cliente.post(
        "/api/auth/cambiar-password", json={"actual": PASSWORD_INICIAL, "nueva": PASSWORD}
    )
    assert respuesta.status_code == 200
    assert respuesta.json()["debe_cambiar_password"] is False
    assert cliente.get("/api/cadenas").status_code == 200
    login(app, "33333333", PASSWORD)


def test_logout_invalida_la_sesion(client: TestClient) -> None:
    token = client.cookies.get("custodia_sesion")
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/auth/yo").status_code == 401
    client.cookies.set("custodia_sesion", token)  # reusar el token viejo no sirve
    assert client.get("/api/auth/yo").status_code == 401


def test_admin_crea_edita_y_desactiva_usuarios(client: TestClient, app: FastAPI) -> None:
    rocha = next(d["id"] for d in client.get("/api/departamentos").json() if d["nombre"] == "Rocha")
    respuesta = client.post("/api/admin/usuarios", json=nuevo_usuario(departamento_id=rocha))
    assert respuesta.status_code == 201
    usuario = respuesta.json()
    assert usuario["ci"] == "45678901"
    assert usuario["email"] == "marta.silva@ejemplo.uy"
    assert usuario["departamento"]["nombre"] == "Rocha"
    assert usuario["debe_cambiar_password"] is True

    duplicado = client.post("/api/admin/usuarios", json=nuevo_usuario())
    assert duplicado.status_code == 409
    assert duplicado.json()["errores"][0]["campo"] == "ci"

    invalido = client.post("/api/admin/usuarios", json=nuevo_usuario(ci="", email="no-es-email", nombre=""))
    assert {e["campo"] for e in invalido.json()["errores"]} == {"ci", "email", "nombre"}

    oficial = login(app, "45678901", PASSWORD_INICIAL)
    editado = client.put(
        f"/api/admin/usuarios/{usuario['id']}",
        json={**nuevo_usuario(tipo="admin", departamento_id=None), "activo": False} | {"ci": None},
    )
    assert editado.status_code == 422  # la cédula no se edita
    editado = client.put(
        f"/api/admin/usuarios/{usuario['id']}",
        json={k: v for k, v in nuevo_usuario(tipo="admin").items() if k != "ci"} | {"activo": False},
    )
    assert editado.status_code == 200
    assert editado.json()["tipo"] == "admin"
    assert editado.json()["departamento"] is None
    assert oficial.get("/api/auth/yo").status_code == 401  # desactivado: pierde la sesión
    respuesta = TestClient(app).post("/api/auth/login", json={"ci": "45678901", "password": PASSWORD_INICIAL})
    assert respuesta.status_code == 403

    listado = client.get("/api/admin/usuarios", params={"q": "silva"}).json()
    assert [u["ci"] for u in listado["items"]] == ["45678901"]


def test_admin_no_puede_quitarse_acceso(client: TestClient) -> None:
    yo = client.get("/api/auth/yo").json()
    datos = {"nombre": "Nombre", "apellido": "Apellido", "tipo": "admin"}
    respuesta = client.put(f"/api/admin/usuarios/{yo['id']}", json=datos | {"activo": False})
    assert respuesta.json()["errores"][0]["campo"] == "activo"
    respuesta = client.put(f"/api/admin/usuarios/{yo['id']}", json=datos | {"tipo": "oficial"})
    assert respuesta.json()["errores"][0]["campo"] == "tipo"


def test_resetear_contrasena(client: TestClient, app: FastAPI) -> None:
    crear_usuario(app, "55555555", password=PASSWORD, debe_cambiar_password=False)
    oficial = login(app, "55555555", PASSWORD)
    usuario_id = next(
        u["id"] for u in client.get("/api/admin/usuarios").json()["items"] if u["ci"] == "55555555"
    )

    respuesta = client.post(f"/api/admin/usuarios/{usuario_id}/resetear-password")
    assert respuesta.json()["debe_cambiar_password"] is True
    assert oficial.get("/api/auth/yo").status_code == 401
    login(app, "55555555", PASSWORD_INICIAL)
