"""Formato uniforme de errores de la API: {"detail": str, "errores": [{"campo", "mensaje"}]}."""

from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from .services import ErrorCampo, ReglaDeNegocioError


class CamposInvalidosError(Exception):
    """Error de negocio asociado a campos concretos del formulario."""

    def __init__(self, detalle: str, errores: list[ErrorCampo], status_code: int = 422) -> None:
        super().__init__(detalle)
        self.errores = errores
        self.status_code = status_code


class CierreInvalidoError(CamposInvalidosError):
    def __init__(self, errores: list[ErrorCampo]) -> None:
        super().__init__("No se puede cerrar la cadena", errores)


def _mensaje(error: dict[str, Any]) -> str:
    """Traduce los errores más comunes de Pydantic al español."""
    tipo, ctx = error["type"], error.get("ctx") or {}
    match tipo:
        case "missing" | "string_too_short" | "too_short":
            return "Campo obligatorio"
        case "string_too_long":
            return f"Máximo {ctx.get('max_length')} caracteres"
        case "too_long":
            return f"Máximo {ctx.get('max_length')} elementos"
        case "greater_than_equal":
            return f"Debe ser mayor o igual a {ctx.get('ge')}"
        case "less_than_equal":
            return f"Debe ser menor o igual a {ctx.get('le')}"
        case "int_parsing" | "int_type" | "int_from_float":
            return "Debe ser un número entero"
        case "date_parsing" | "date_from_datetime_parsing" | "date_type":
            return "Fecha inválida"
        case "time_parsing" | "time_type":
            return "Hora inválida"
        case "enum" | "literal_error":
            return "Valor no permitido"
        case "extra_forbidden":
            return "Campo no permitido"
        case "value_error":
            return str(error["msg"]).removeprefix("Value error, ")
        case _:
            return str(error["msg"])


def _campo(loc: tuple[Any, ...]) -> str:
    partes = [str(p) for p in loc if p not in ("body", "query", "path")]
    return ".".join(partes)


def registrar_manejadores(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    async def _validacion(_: Request, exc: RequestValidationError) -> JSONResponse:
        errores = [{"campo": _campo(e["loc"]), "mensaje": _mensaje(e)} for e in exc.errors()]
        return JSONResponse(status_code=422, content={"detail": "Datos inválidos", "errores": errores})

    @app.exception_handler(CamposInvalidosError)
    async def _campos(_: Request, exc: CamposInvalidosError) -> JSONResponse:
        errores = [{"campo": e.campo, "mensaje": e.mensaje} for e in exc.errores]
        return JSONResponse(status_code=exc.status_code, content={"detail": str(exc), "errores": errores})

    @app.exception_handler(ReglaDeNegocioError)
    async def _regla(_: Request, exc: ReglaDeNegocioError) -> JSONResponse:
        return JSONResponse(status_code=409, content={"detail": str(exc), "errores": []})
