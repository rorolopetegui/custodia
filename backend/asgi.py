"""Entrada para desarrollo local: `uvicorn asgi:app --reload` desde backend/."""

from custodia.main import create_app

app = create_app()
