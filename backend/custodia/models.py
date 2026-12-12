"""Modelo de datos (SQLAlchemy 2)."""

import enum
from datetime import UTC, date, datetime, time

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    Time,
    TypeDecorator,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

TRASPASOS_POR_PAGINA = 3
"""Bloques de continuidad por hoja, igual que en el formulario en papel."""


def ahora_utc() -> datetime:
    return datetime.now(UTC)


def _enum(tipo: type[enum.Enum]) -> Enum:
    # Guarda el valor (no el nombre) como texto, portable entre SQLite y Postgres.
    return Enum(
        tipo,
        native_enum=False,
        length=30,
        values_callable=lambda miembros: [m.value for m in miembros],
        validate_strings=True,
    )


class FechaHoraUTC(TypeDecorator[datetime]):
    """Fecha y hora siempre con zona horaria, guardada en UTC (también en SQLite)."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect: object) -> datetime | None:
        if value is not None:
            if value.tzinfo is None:
                raise ValueError("Se esperaba una fecha y hora con zona horaria")
            value = value.astimezone(UTC)
        return value

    def process_result_value(self, value: datetime | None, dialect: object) -> datetime | None:
        if value is not None and value.tzinfo is None:
            value = value.replace(tzinfo=UTC)
        return value


class Base(DeclarativeBase):
    pass


class EstadoCadena(enum.StrEnum):
    BORRADOR = "borrador"
    CERRADA = "cerrada"


class RolEscena(enum.StrEnum):
    FIJACION = "fijacion"
    FOTOGRAFO = "fotografo"
    PLANIMETRICO = "planimetrico"
    COLECCION = "coleccion"
    EMBALAJE = "embalaje"
    ETIQUETADO = "etiquetado"
    PRESERVACION = "preservacion"


ETIQUETAS_ROL: dict[RolEscena, str] = {
    RolEscena.FIJACION: "Fijación",
    RolEscena.FOTOGRAFO: "Fotógrafo",
    RolEscena.PLANIMETRICO: "Planimétrico",
    RolEscena.COLECCION: "Colección",
    RolEscena.EMBALAJE: "Embalaje",
    RolEscena.ETIQUETADO: "Etiquetado",
    RolEscena.PRESERVACION: "Preservación",
}
"""Todas las tareas son obligatorias. Quien hizo la preservación es el funcionario de custodia."""


class RolPersona(enum.StrEnum):
    """Personas vinculadas al hecho (no son funcionarios)."""

    VICTIMA = "victima"
    INDAGADO = "indagado"
    TESTIGO = "testigo"
    DENUNCIANTE = "denunciante"


ETIQUETAS_ROL_PERSONA: dict[RolPersona, str] = {
    RolPersona.VICTIMA: "Víctima",
    RolPersona.INDAGADO: "Indagado",
    RolPersona.TESTIGO: "Testigo del evento",
    RolPersona.DENUNCIANTE: "Denunciante",
}


class TipoTraspaso(enum.StrEnum):
    FUNCIONARIOS = "funcionarios"
    """Entre funcionarios (traslado, depósito, fiscalía...)."""
    LABORATORIO = "laboratorio"
    """Recepción de la evidencia en un laboratorio."""


class TipoEvento(enum.StrEnum):
    CADENA_CREADA = "cadena_creada"
    BORRADOR_GUARDADO = "borrador_guardado"
    CADENA_CERRADA = "cadena_cerrada"
    TRASPASO_ACEPTADO = "traspaso_aceptado"
    TRASPASO_RECHAZADO = "traspaso_rechazado"
    CADENA_MODIFICADA = "cadena_modificada"
    MODIFICACION_REVERTIDA = "modificacion_revertida"


class TipoUsuario(enum.StrEnum):
    ADMIN = "admin"
    OFICIAL = "oficial"


class Departamento(Base):
    __tablename__ = "departamento"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(40), unique=True)
    letra: Mapped[str] = mapped_column(String(1), unique=True)


class Usuario(Base):
    """Oficial que usa el sistema. Se identifica con su cédula."""

    __tablename__ = "usuario"

    id: Mapped[int] = mapped_column(primary_key=True)
    ci: Mapped[str] = mapped_column(String(8), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(160))
    tipo: Mapped[TipoUsuario] = mapped_column(_enum(TipoUsuario), default=TipoUsuario.OFICIAL)
    nombre: Mapped[str] = mapped_column(String(60))
    apellido: Mapped[str] = mapped_column(String(60))
    grado: Mapped[str | None] = mapped_column(String(40))
    departamento_id: Mapped[int | None] = mapped_column(ForeignKey("departamento.id"))
    dependencia: Mapped[str | None] = mapped_column(String(120))
    telefono: Mapped[str | None] = mapped_column(String(20))
    email: Mapped[str | None] = mapped_column(String(120))
    activo: Mapped[bool] = mapped_column(Boolean, default=True)
    debe_cambiar_password: Mapped[bool] = mapped_column(Boolean, default=True)
    # Se incrementa al cambiar o resetear la contraseña y al salir: invalida las sesiones anteriores.
    version_sesion: Mapped[int] = mapped_column(Integer, default=0)
    creado_en: Mapped[datetime] = mapped_column(FechaHoraUTC(), default=ahora_utc)

    departamento: Mapped[Departamento | None] = relationship(lazy="joined")

    @property
    def nombre_completo(self) -> str:
        return f"{self.nombre} {self.apellido}"


class Contador(Base):
    """Contadores atómicos. Hoy solo existe el del Nº de Referencia nacional."""

    __tablename__ = "contador"

    nombre: Mapped[str] = mapped_column(String(40), primary_key=True)
    valor: Mapped[int] = mapped_column(Integer, default=0)


class Cadena(Base):
    __tablename__ = "cadena"

    id: Mapped[int] = mapped_column(primary_key=True)
    correlativo: Mapped[int] = mapped_column(Integer, unique=True)
    nro_referencia: Mapped[str] = mapped_column(String(9), unique=True, index=True)
    departamento_id: Mapped[int] = mapped_column(ForeignKey("departamento.id"), index=True)
    estado: Mapped[EstadoCadena] = mapped_column(
        _enum(EstadoCadena), default=EstadoCadena.BORRADOR, index=True
    )

    nro_caso: Mapped[str | None] = mapped_column(String(40))
    nro_sgsp: Mapped[str | None] = mapped_column(String(8), index=True)
    fecha: Mapped[date] = mapped_column(Date)
    hora: Mapped[time] = mapped_column(Time)
    unidad_solicitante: Mapped[str | None] = mapped_column(String(120))
    direccion: Mapped[str | None] = mapped_column(String(200))
    observaciones: Mapped[str | None] = mapped_column(Text)

    custodio_grado: Mapped[str | None] = mapped_column(String(40))
    custodio_nombre: Mapped[str | None] = mapped_column(String(120))
    custodio_ci: Mapped[str | None] = mapped_column(String(8))
    custodio_aclaracion: Mapped[str | None] = mapped_column(String(120))
    custodio_firma: Mapped[str | None] = mapped_column(Text, deferred=True)

    creado_en: Mapped[datetime] = mapped_column(FechaHoraUTC(), default=ahora_utc)
    actualizado_en: Mapped[datetime] = mapped_column(FechaHoraUTC(), default=ahora_utc, onupdate=ahora_utc)
    cerrado_en: Mapped[datetime | None] = mapped_column(FechaHoraUTC())

    departamento: Mapped[Departamento] = relationship(lazy="joined")
    participantes: Mapped[list["Participante"]] = relationship(
        back_populates="cadena", cascade="all, delete-orphan", order_by="Participante.orden"
    )
    personas: Mapped[list["PersonaVinculada"]] = relationship(
        back_populates="cadena", cascade="all, delete-orphan", order_by="PersonaVinculada.orden"
    )
    evidencias: Mapped[list["Evidencia"]] = relationship(
        back_populates="cadena", cascade="all, delete-orphan", order_by="Evidencia.orden"
    )
    traspasos: Mapped[list["Traspaso"]] = relationship(
        back_populates="cadena", cascade="all, delete-orphan", order_by="Traspaso.orden"
    )
    modificaciones: Mapped[list["Modificacion"]] = relationship(
        back_populates="cadena", cascade="all, delete-orphan", order_by="Modificacion.id"
    )

    @property
    def custodio_actual(self) -> str | None:
        """Quién tiene la evidencia: el último receptor que aceptó, o el custodio de la escena."""
        for traspaso in reversed(self.traspasos):
            if traspaso.aceptado:
                return traspaso.recibe_nombre
        return self.custodio_nombre

    @property
    def paginas_continuidad(self) -> int:
        return -(-len(self.traspasos) // TRASPASOS_POR_PAGINA)

    @property
    def cantidad_evidencias(self) -> int:
        return sum(e.cantidad for e in self.evidencias)


class Participante(Base):
    __tablename__ = "participante"

    id: Mapped[int] = mapped_column(primary_key=True)
    cadena_id: Mapped[int] = mapped_column(ForeignKey("cadena.id", ondelete="CASCADE"), index=True)
    orden: Mapped[int] = mapped_column(Integer)
    rol: Mapped[RolEscena] = mapped_column(_enum(RolEscena))
    grado: Mapped[str | None] = mapped_column(String(40))
    nombre: Mapped[str | None] = mapped_column(String(120))
    ci: Mapped[str | None] = mapped_column(String(8))
    firma: Mapped[str | None] = mapped_column(Text, deferred=True)

    cadena: Mapped[Cadena] = relationship(back_populates="participantes")


class PersonaVinculada(Base):
    """Víctima, indagado, testigo o denunciante del hecho."""

    __tablename__ = "persona_vinculada"

    id: Mapped[int] = mapped_column(primary_key=True)
    cadena_id: Mapped[int] = mapped_column(ForeignKey("cadena.id", ondelete="CASCADE"), index=True)
    orden: Mapped[int] = mapped_column(Integer)
    rol: Mapped[RolPersona] = mapped_column(_enum(RolPersona))
    nombre: Mapped[str | None] = mapped_column(String(120))
    ci: Mapped[str | None] = mapped_column(String(8))

    cadena: Mapped[Cadena] = relationship(back_populates="personas")


class Evidencia(Base):
    __tablename__ = "evidencia"

    id: Mapped[int] = mapped_column(primary_key=True)
    cadena_id: Mapped[int] = mapped_column(ForeignKey("cadena.id", ondelete="CASCADE"), index=True)
    orden: Mapped[int] = mapped_column(Integer)
    cantidad: Mapped[int] = mapped_column(Integer)
    descripcion: Mapped[str] = mapped_column(Text)

    cadena: Mapped[Cadena] = relationship(back_populates="evidencias")


class Traspaso(Base):
    """Bloque de la hoja de continuidad. Solo se insertan, nunca se editan ni borran."""

    __tablename__ = "traspaso"
    __table_args__ = (UniqueConstraint("cadena_id", "orden"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    cadena_id: Mapped[int] = mapped_column(ForeignKey("cadena.id", ondelete="CASCADE"), index=True)
    orden: Mapped[int] = mapped_column(Integer)
    tipo: Mapped[TipoTraspaso] = mapped_column(_enum(TipoTraspaso), default=TipoTraspaso.FUNCIONARIOS)
    laboratorio: Mapped[str | None] = mapped_column(String(120))
    fecha: Mapped[date] = mapped_column(Date)
    hora: Mapped[time] = mapped_column(Time)

    entrega_grado: Mapped[str | None] = mapped_column(String(40))
    entrega_nombre: Mapped[str] = mapped_column(String(120))
    entrega_dependencia: Mapped[str] = mapped_column(String(120))
    entrega_aclaracion: Mapped[str | None] = mapped_column(String(120))
    entrega_firma: Mapped[str] = mapped_column(Text, deferred=True)

    recibe_grado: Mapped[str | None] = mapped_column(String(40))
    recibe_nombre: Mapped[str] = mapped_column(String(120))
    recibe_dependencia: Mapped[str] = mapped_column(String(120))
    recibe_aclaracion: Mapped[str | None] = mapped_column(String(120))
    recibe_firma: Mapped[str] = mapped_column(Text, deferred=True)

    aceptado: Mapped[bool] = mapped_column(Boolean)
    observaciones: Mapped[str | None] = mapped_column(Text)
    creado_en: Mapped[datetime] = mapped_column(FechaHoraUTC(), default=ahora_utc)

    cadena: Mapped[Cadena] = relationship(back_populates="traspasos")
    indicios: Mapped[list["IndicioDerivado"]] = relationship(
        back_populates="traspaso", cascade="all, delete-orphan", order_by="IndicioDerivado.orden"
    )


class IndicioDerivado(Base):
    """Indicio o evidencia que se deriva en una recepción en laboratorio, con el estudio pedido."""

    __tablename__ = "indicio_derivado"

    id: Mapped[int] = mapped_column(primary_key=True)
    traspaso_id: Mapped[int] = mapped_column(ForeignKey("traspaso.id", ondelete="CASCADE"), index=True)
    orden: Mapped[int] = mapped_column(Integer)
    cantidad: Mapped[int] = mapped_column(Integer)
    descripcion: Mapped[str] = mapped_column(Text)
    estudio: Mapped[str | None] = mapped_column(Text)

    traspaso: Mapped[Traspaso] = relationship(back_populates="indicios")


class Modificacion(Base):
    """Cambio al registro de escena de una cadena ya cerrada.

    Guarda quién lo hizo, el motivo, qué cambió y cómo estaba el registro antes, para poder revertirlo.
    """

    __tablename__ = "modificacion"

    id: Mapped[int] = mapped_column(primary_key=True)
    cadena_id: Mapped[int] = mapped_column(ForeignKey("cadena.id", ondelete="CASCADE"), index=True)
    usuario_id: Mapped[int | None] = mapped_column(ForeignKey("usuario.id"))
    motivo: Mapped[str] = mapped_column(Text)
    # Lista de {"campo", "antes", "despues"} en texto legible.
    cambios: Mapped[list[dict[str, str | None]]] = mapped_column(JSON)
    # Registro de escena completo antes del cambio, con el formato de CadenaBorrador.
    escena_anterior: Mapped[dict[str, object]] = mapped_column(JSON, deferred=True)
    ocurrido_en: Mapped[datetime] = mapped_column(FechaHoraUTC(), default=ahora_utc)
    revertida_en: Mapped[datetime | None] = mapped_column(FechaHoraUTC())
    revertida_por_id: Mapped[int | None] = mapped_column(ForeignKey("usuario.id"))

    cadena: Mapped[Cadena] = relationship(back_populates="modificaciones")
    usuario: Mapped[Usuario | None] = relationship(foreign_keys=[usuario_id], lazy="joined")
    revertida_por: Mapped[Usuario | None] = relationship(foreign_keys=[revertida_por_id], lazy="joined")


class Evento(Base):
    """Registro de auditoría: una fila por cada acción sobre una cadena."""

    __tablename__ = "evento"

    id: Mapped[int] = mapped_column(primary_key=True)
    tipo: Mapped[TipoEvento] = mapped_column(_enum(TipoEvento), index=True)
    cadena_id: Mapped[int] = mapped_column(ForeignKey("cadena.id", ondelete="CASCADE"), index=True)
    departamento_id: Mapped[int] = mapped_column(ForeignKey("departamento.id"), index=True)
    usuario_id: Mapped[int | None] = mapped_column(ForeignKey("usuario.id"))
    detalle: Mapped[str | None] = mapped_column(String(300))
    ocurrido_en: Mapped[datetime] = mapped_column(FechaHoraUTC(), default=ahora_utc, index=True)

    cadena: Mapped[Cadena] = relationship(lazy="joined", innerjoin=True)
    departamento: Mapped[Departamento] = relationship(lazy="joined", innerjoin=True)
    usuario: Mapped[Usuario | None] = relationship(lazy="joined")

    @property
    def nro_referencia(self) -> str:
        return self.cadena.nro_referencia
