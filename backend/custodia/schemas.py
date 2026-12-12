"""Esquemas de entrada y salida de la API (Pydantic 2)."""

import re
from datetime import date, datetime, time
from typing import Annotated, Any, Self

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)

from .models import EstadoCadena, RolEscena, RolPersona, TipoEvento, TipoTraspaso, TipoUsuario
from .seguridad import PASSWORD_INICIAL

FIRMA_PREFIJO = "data:image/png;base64,"
FIRMA_MAX_CARACTERES = 400_000


def _vacio_a_none(valor: object) -> object:
    if isinstance(valor, str):
        valor = valor.strip()
        return valor or None
    return valor


def _normalizar_ci(valor: object) -> object:
    valor = _vacio_a_none(valor)
    if isinstance(valor, str):
        valor = re.sub(r"[.\-\s]", "", valor)
        if not re.fullmatch(r"\d{6,8}", valor):
            raise ValueError("La cédula debe tener entre 6 y 8 dígitos")
    return valor


def _ci_obligatoria(valor: object) -> object:
    valor = _normalizar_ci(valor)
    if valor is None:
        raise ValueError("Campo obligatorio")
    return valor


def _validar_telefono(valor: str | None) -> str | None:
    if valor is not None and not re.fullmatch(r"\+?[\d\s\-()]{6,20}", valor):
        raise ValueError("Teléfono inválido")
    return valor


def _validar_email(valor: str | None) -> str | None:
    if valor is None:
        return None
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", valor):
        raise ValueError("Email inválido")
    return valor.lower()


def _validar_sgsp(valor: str | None) -> str | None:
    if valor is not None and not re.fullmatch(r"\d{8}", valor):
        raise ValueError("El Nº SGSP debe tener exactamente 8 dígitos")
    return valor


def _validar_firma(valor: str | None) -> str | None:
    if valor is None:
        return None
    if not valor.startswith(FIRMA_PREFIJO):
        raise ValueError("La firma debe ser una imagen PNG")
    if len(valor) > FIRMA_MAX_CARACTERES:
        raise ValueError("La imagen de la firma es demasiado grande")
    return valor


def _texto(max_length: int) -> Any:
    """Texto opcional: se recorta y el vacío se guarda como None."""
    return Annotated[
        Annotated[str, StringConstraints(max_length=max_length)] | None,
        BeforeValidator(_vacio_a_none),
        Field(default=None),
    ]


def _texto_obligatorio(max_length: int) -> Any:
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=max_length)]


Texto40 = _texto(40)
Texto120 = _texto(120)
Texto200 = _texto(200)
Texto2000 = _texto(2000)
Texto4000 = _texto(4000)
Texto20 = _texto(20)
Obligatorio60 = _texto_obligatorio(60)
Obligatorio120 = _texto_obligatorio(120)
Obligatorio2000 = _texto_obligatorio(2000)

Ci = Annotated[str | None, BeforeValidator(_normalizar_ci), Field(default=None)]
CiObligatoria = Annotated[str, BeforeValidator(_ci_obligatoria)]
Telefono = Annotated[Texto20, AfterValidator(_validar_telefono)]
Email = Annotated[Texto120, AfterValidator(_validar_email)]
Password = Annotated[str, StringConstraints(min_length=1, max_length=128)]
NroSgsp = Annotated[
    str | None, BeforeValidator(_vacio_a_none), AfterValidator(_validar_sgsp), Field(default=None)
]
Firma = Annotated[
    str | None, BeforeValidator(_vacio_a_none), AfterValidator(_validar_firma), Field(default=None)
]
FirmaObligatoria = Annotated[str, AfterValidator(_validar_firma)]


class _Entrada(BaseModel):
    model_config = ConfigDict(extra="forbid")


class _Salida(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- Entrada ----------


class CadenaCrear(_Entrada):
    departamento_id: int


class ParticipanteEntrada(_Entrada):
    rol: RolEscena
    grado: Texto40
    nombre: Texto120
    ci: Ci
    firma: Firma


class PersonaEntrada(_Entrada):
    rol: RolPersona
    nombre: Texto120
    ci: Ci


class EvidenciaEntrada(_Entrada):
    cantidad: int = Field(ge=1, le=100_000)
    descripcion: Obligatorio2000


class CadenaBorrador(_Entrada):
    """Contenido editable del registro de escena. Reemplaza el borrador completo."""

    nro_caso: Texto40
    nro_sgsp: NroSgsp
    fecha: date
    hora: time
    unidad_solicitante: Texto120
    direccion: Texto200
    observaciones: Texto4000
    custodio_aclaracion: Texto120
    participantes: list[ParticipanteEntrada] = Field(default_factory=list, max_length=30)
    personas: list[PersonaEntrada] = Field(default_factory=list, max_length=30)
    evidencias: list[EvidenciaEntrada] = Field(default_factory=list, max_length=200)


class CadenaModificacion(CadenaBorrador):
    """Cambio al registro de escena de una cadena cerrada: el registro completo más el motivo."""

    motivo: Obligatorio2000


class IndicioDerivadoEntrada(_Entrada):
    cantidad: int = Field(ge=1, le=100_000)
    descripcion: Obligatorio2000
    estudio: Texto2000


class TraspasoEntrada(_Entrada):
    tipo: TipoTraspaso = TipoTraspaso.FUNCIONARIOS
    laboratorio: Texto120
    fecha: date
    hora: time
    entrega_grado: Texto40
    entrega_nombre: Obligatorio120
    entrega_dependencia: Obligatorio120
    entrega_aclaracion: Texto120
    entrega_firma: FirmaObligatoria
    recibe_grado: Texto40
    recibe_nombre: Obligatorio120
    recibe_dependencia: Obligatorio120
    recibe_aclaracion: Texto120
    recibe_firma: FirmaObligatoria
    aceptado: bool
    observaciones: Texto2000
    indicios: list[IndicioDerivadoEntrada] = Field(default_factory=list, max_length=200)

    @model_validator(mode="after")
    def _rechazo_con_motivo(self) -> Self:
        if self.tipo is TipoTraspaso.LABORATORIO:
            if not self.laboratorio:
                raise ValueError("Indicá el laboratorio destinatario")
            if not self.indicios:
                raise ValueError("Indicá qué indicios o evidencias se derivan al laboratorio")
        else:
            self.laboratorio = None
            self.indicios = []
        if not self.aceptado and not self.observaciones:
            raise ValueError("Si se rechaza la evidencia hay que indicar el motivo en observaciones")
        return self


class LoginEntrada(_Entrada):
    ci: CiObligatoria
    password: Password


class CambioPasswordEntrada(_Entrada):
    actual: Password
    nueva: Annotated[str, StringConstraints(min_length=8, max_length=128)]

    @model_validator(mode="after")
    def _nueva_distinta(self) -> Self:
        if self.nueva == PASSWORD_INICIAL:
            raise ValueError("La nueva contraseña no puede ser la contraseña inicial")
        if self.nueva == self.actual:
            raise ValueError("La nueva contraseña tiene que ser distinta de la actual")
        return self


class UsuarioDatos(_Entrada):
    """Datos editables de un oficial."""

    tipo: TipoUsuario = TipoUsuario.OFICIAL
    nombre: Obligatorio60
    apellido: Obligatorio60
    grado: Texto40
    departamento_id: int | None = None
    dependencia: Texto120
    telefono: Telefono
    email: Email


class UsuarioCrear(UsuarioDatos):
    ci: CiObligatoria


class UsuarioEditar(UsuarioDatos):
    activo: bool = True


# ---------- Salida ----------


class DepartamentoSalida(_Salida):
    id: int
    nombre: str
    letra: str


class ParticipanteSalida(_Salida):
    rol: RolEscena
    grado: str | None
    nombre: str | None
    ci: str | None
    firma: str | None


class PersonaSalida(_Salida):
    rol: RolPersona
    nombre: str | None
    ci: str | None


class EvidenciaSalida(_Salida):
    cantidad: int
    descripcion: str


class IndicioDerivadoSalida(_Salida):
    cantidad: int
    descripcion: str
    estudio: str | None


class TraspasoSalida(_Salida):
    id: int
    orden: int
    tipo: TipoTraspaso
    laboratorio: str | None
    fecha: date
    hora: time
    entrega_grado: str | None
    entrega_nombre: str
    entrega_dependencia: str
    entrega_aclaracion: str | None
    entrega_firma: str
    recibe_grado: str | None
    recibe_nombre: str
    recibe_dependencia: str
    recibe_aclaracion: str | None
    recibe_firma: str
    aceptado: bool
    observaciones: str | None
    indicios: list[IndicioDerivadoSalida]
    creado_en: datetime


class CadenaResumen(_Salida):
    nro_referencia: str
    departamento: DepartamentoSalida
    estado: EstadoCadena
    nro_caso: str | None
    nro_sgsp: str | None
    fecha: date
    hora: time
    direccion: str | None
    cantidad_evidencias: int
    custodio_actual: str | None
    actualizado_en: datetime


class CadenaDetalle(CadenaResumen):
    unidad_solicitante: str | None
    observaciones: str | None
    custodio_grado: str | None
    custodio_nombre: str | None
    custodio_ci: str | None
    custodio_aclaracion: str | None
    custodio_firma: str | None
    participantes: list[ParticipanteSalida]
    personas: list[PersonaSalida]
    evidencias: list[EvidenciaSalida]
    traspasos: list[TraspasoSalida]
    modificaciones: list["ModificacionSalida"]
    paginas_continuidad: int
    creado_en: datetime
    cerrado_en: datetime | None


class Pagina[T](BaseModel):
    items: list[T]
    total: int


class UsuarioResumen(_Salida):
    ci: str
    nombre: str
    apellido: str
    grado: str | None


class UsuarioSalida(UsuarioResumen):
    id: int
    tipo: TipoUsuario
    departamento: DepartamentoSalida | None
    dependencia: str | None
    telefono: str | None
    email: str | None
    activo: bool
    debe_cambiar_password: bool
    creado_en: datetime


class Cambio(BaseModel):
    campo: str
    antes: str | None
    despues: str | None


class ModificacionSalida(_Salida):
    id: int
    ocurrido_en: datetime
    motivo: str
    cambios: list[Cambio]
    usuario: UsuarioResumen | None
    revertida_en: datetime | None
    revertida_por: UsuarioResumen | None


class EventoSalida(_Salida):
    id: int
    tipo: TipoEvento
    ocurrido_en: datetime
    detalle: str | None
    nro_referencia: str
    departamento: DepartamentoSalida
    usuario: UsuarioResumen | None


class Totales(BaseModel):
    cadenas: int
    borradores: int
    cerradas: int
    traspasos: int
    rechazos: int
    evidencias: int


class ConteoDepartamento(BaseModel):
    departamento: DepartamentoSalida
    borradores: int
    cerradas: int


class ActividadDiaria(BaseModel):
    fecha: date
    creadas: int
    cerradas: int
    traspasos: int


class ResumenAdmin(BaseModel):
    totales: Totales
    por_departamento: list[ConteoDepartamento]
    actividad_diaria: list[ActividadDiaria]


class DatosPruebaSalida(BaseModel):
    cadenas: int


CadenaDetalle.model_rebuild()
