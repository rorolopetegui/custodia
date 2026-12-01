"""Configuración leída de variables de entorno."""

import os
from dataclasses import dataclass
from pathlib import Path
from zoneinfo import ZoneInfo

ZONA_HORARIA = ZoneInfo("America/Montevideo")

_SQLITE_LOCAL = f"sqlite:///{Path(__file__).resolve().parent.parent / 'custodia.db'}"


def normalizar_url_db(url: str) -> str:
    """Adapta las URLs de Postgres (Neon, Vercel) al driver psycopg 3."""
    for prefijo in ("postgres://", "postgresql://"):
        if url.startswith(prefijo):
            return "postgresql+psycopg://" + url[len(prefijo) :]
    return url


@dataclass(frozen=True)
class Settings:
    database_url: str
    admin_token: str | None

    @classmethod
    def desde_entorno(cls) -> "Settings":
        url = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL") or _SQLITE_LOCAL
        return cls(
            database_url=normalizar_url_db(url),
            admin_token=os.environ.get("ADMIN_TOKEN") or None,
        )
