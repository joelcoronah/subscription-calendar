"""Punto de entrada para uvicorn.

    uv run uvicorn --app-dir src infrastructure.api.main:app --reload

La ruta del fichero SQLite se toma de ``SUBSCRIPTIONS_DB_PATH`` (por defecto
``subscriptions.db`` en el directorio actual).
"""

from __future__ import annotations

import os

from infrastructure.api.app import create_app

app = create_app(database=os.environ.get("SUBSCRIPTIONS_DB_PATH", "subscriptions.db"))
