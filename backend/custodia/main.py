"""Aplicación FastAPI."""

from fastapi import FastAPI

from .config import Settings
from .db import crear_engine, crear_sessionmaker, inicializar
from .errors import registrar_manejadores
from .routers import admin, auth, cadenas, departamentos, usuarios


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.desde_entorno()
    engine = crear_engine(settings.database_url)
    inicializar(engine)

    app = FastAPI(
        title="Cadena de Custodia Digital",
        description="Prototipo: Registro de Cadena de Custodia de Evidencias Físicas.",
        version="0.1.0",
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        redoc_url=None,
    )
    app.state.settings = settings
    app.state.sessionmaker = crear_sessionmaker(engine)

    registrar_manejadores(app)
    app.include_router(auth.router)
    app.include_router(departamentos.router)
    app.include_router(cadenas.router)
    app.include_router(admin.router)
    app.include_router(usuarios.router)

    @app.get("/api/salud", tags=["sistema"])
    def salud() -> dict[str, str]:
        return {"estado": "ok"}

    return app
