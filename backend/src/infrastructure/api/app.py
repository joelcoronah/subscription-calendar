"""Factory de la aplicación FastAPI."""

from __future__ import annotations

from collections.abc import AsyncIterator, Callable, Sequence
from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from application.ports import EmailNotifier
from application.use_cases import SubscriptionNotFoundError
from domain.models import InvalidSubscriptionError
from infrastructure.api.dependencies import Container
from infrastructure.api.routes import router
from infrastructure.db.sqlite_repository import SQLiteSubscriptionRepository
from infrastructure.notifications.console import ConsoleEmailNotifier

DEFAULT_CORS_ORIGINS = ("http://localhost:3000",)


def create_app(
    *,
    database: str | Path = ":memory:",
    notifier: EmailNotifier | None = None,
    today: Callable[[], date] = date.today,
    cors_origins: Sequence[str] = DEFAULT_CORS_ORIGINS,
) -> FastAPI:
    """Construye la app con sus adaptadores. Los parámetros permiten sustituirlos en tests."""
    repository = SQLiteSubscriptionRepository(database)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        repository.close()

    app = FastAPI(title="Subscription Calendar", version="0.1.0", lifespan=lifespan)
    app.state.container = Container(
        repository=repository,
        notifier=notifier or ConsoleEmailNotifier(),
        today=today,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(cors_origins),
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(router)

    @app.exception_handler(InvalidSubscriptionError)
    async def _invalid_subscription(_: Request, exc: InvalidSubscriptionError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, content={"detail": str(exc)}
        )

    @app.exception_handler(SubscriptionNotFoundError)
    async def _not_found(_: Request, exc: SubscriptionNotFoundError) -> JSONResponse:
        return JSONResponse(status_code=status.HTTP_404_NOT_FOUND, content={"detail": str(exc)})

    return app
