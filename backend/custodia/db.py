"""Conexión a la base de datos e inicialización (tablas y datos fijos)."""

from sqlalchemy import Engine, create_engine, event, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import NullPool

from .departamentos import DEPARTAMENTOS
from .models import Base, Contador, Departamento

CONTADOR_REFERENCIA = "nro_referencia"


def crear_engine(url: str) -> Engine:
    if url.startswith("sqlite"):
        engine = create_engine(url, connect_args={"check_same_thread": False})

        @event.listens_for(engine, "connect")
        def _activar_foreign_keys(conexion, _registro):  # type: ignore[no-untyped-def]
            cursor = conexion.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

        return engine

    # Serverless: sin pool propio (cada invocación abre y cierra). prepare_threshold=None
    # evita errores con el pooler de Neon (PgBouncer en modo transacción).
    return create_engine(url, poolclass=NullPool, connect_args={"prepare_threshold": None})


def inicializar(engine: Engine) -> None:
    """Crea las tablas que falten y carga departamentos y contadores. Es idempotente."""
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        existentes = set(session.scalars(select(Departamento.letra)))
        session.add_all(
            Departamento(nombre=nombre, letra=letra)
            for nombre, letra in DEPARTAMENTOS
            if letra not in existentes
        )
        if session.get(Contador, CONTADOR_REFERENCIA) is None:
            session.add(Contador(nombre=CONTADOR_REFERENCIA, valor=0))
        try:
            session.commit()
        except IntegrityError:
            # Otra instancia los cargó al mismo tiempo (arranques en frío simultáneos).
            session.rollback()


def crear_sessionmaker(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(engine, expire_on_commit=False)
