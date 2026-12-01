"""Punto de entrada de la función Python en Vercel. Todas las rutas /api/* llegan acá."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from custodia.main import create_app  # noqa: E402

app = create_app()
