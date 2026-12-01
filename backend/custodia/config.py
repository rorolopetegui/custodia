"""Configuración leída de variables de entorno."""

import os
from dataclasses import dataclass
from pathlib import Path
from zoneinfo import ZoneInfo

ZONA_HORARIA = ZoneInfo("America/Montevideo")

_SQLITE_LOCAL = f"sqlite:///{Path(__file__).resolve().parent.parent / 'custodia.db'}"
_SECRETO_DESARROLLO = "solo-para-desarrollo-local-no-usar-en-produccion"


def normalizar_url_db(url: str) -> str:
    """Adapta las URLs de Postgres (Neon, Vercel) al driver psycopg 3."""
    for prefijo in ("postgres://", "postgresql://"):
        if url.startswith(prefijo):
            return "postgresql+psycopg://" + url[len(prefijo) :]
    return url


@dataclass(frozen=True)
class Settings:
    database_url: str
    secret_key: str = _SECRETO_DESARROLLO
    cookie_segura: bool = False
    """Cookie de sesión solo por HTTPS. Activada en Vercel; en local se usa http://."""

    @classmethod
    def desde_entorno(cls) -> "Settings":
        url = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL") or _SQLITE_LOCAL
        en_vercel = os.environ.get("VERCEL") == "1"
        secreto = os.environ.get("SECRET_KEY")
        if not secreto:
            if en_vercel:
                raise RuntimeError("Falta la variable de entorno SECRET_KEY (firma las sesiones)")
            secreto = _SECRETO_DESARROLLO
        return cls(database_url=normalizar_url_db(url), secret_key=secreto, cookie_segura=en_vercel)
