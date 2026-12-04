"""Conexión a la base de datos e inicialización (tablas y datos fijos)."""

from sqlalchemy import Engine, create_engine, event, inspect, select, text
from sqlalchemy.exc import DBAPIError, IntegrityError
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
    _migrar(engine)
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


def _migrar(engine: Engine) -> None:
    """Columnas agregadas después del primer despliegue (create_all no altera tablas existentes)."""
    _agregar_columna(engine, "evento", "usuario_id", "INTEGER REFERENCES usuario(id)")
    _agregar_columna(engine, "traspaso", "tipo", "VARCHAR(30) NOT NULL DEFAULT 'funcionarios'")
    _agregar_columna(engine, "traspaso", "laboratorio", "VARCHAR(120)")
    # La preservación dejó de ser un rol de participante: la hace el funcionario de custodia.
    with engine.begin() as conexion:
        conexion.execute(text("DELETE FROM participante WHERE rol = 'preservacion'"))


def _agregar_columna(engine: Engine, tabla: str, columna: str, definicion: str) -> None:
    if columna in {c["name"] for c in inspect(engine).get_columns(tabla)}:
        return
    try:
        with engine.begin() as conexion:
            conexion.execute(text(f"ALTER TABLE {tabla} ADD COLUMN {columna} {definicion}"))
    except DBAPIError:
        # Otra instancia la agregó al mismo tiempo.
        pass


def crear_sessionmaker(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(engine, expire_on_commit=False)
