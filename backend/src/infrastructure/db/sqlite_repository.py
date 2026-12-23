"""Adaptador SQLite del puerto ``SubscriptionRepository``."""

from __future__ import annotations

import sqlite3
import threading
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import date
from decimal import Decimal
from pathlib import Path

from domain.models import BillingCycle, Subscription, SubscriptionId, SubscriptionSource

_SCHEMA = """
CREATE TABLE IF NOT EXISTS subscriptions (
    id                   TEXT PRIMARY KEY,
    name                 TEXT    NOT NULL,
    amount               TEXT    NOT NULL,  -- Decimal como texto: sin pérdida de precisión
    currency             TEXT    NOT NULL,
    billing_cycle        TEXT    NOT NULL,
    next_billing_date    TEXT    NOT NULL,  -- ISO 8601 (YYYY-MM-DD)
    reminder_days_before INTEGER NOT NULL,
    category             TEXT,
    source               TEXT    NOT NULL,
    active               INTEGER NOT NULL
)
"""

_COLUMNS = (
    "id",
    "name",
    "amount",
    "currency",
    "billing_cycle",
    "next_billing_date",
    "reminder_days_before",
    "category",
    "source",
    "active",
)
_SELECT = f"SELECT {', '.join(_COLUMNS)} FROM subscriptions"


class SQLiteSubscriptionRepository:
    """Persistencia en SQLite. Crea la tabla al construirse si no existe.

    Usa una única conexión protegida por un lock: FastAPI ejecuta los endpoints
    síncronos en un pool de hilos, y así ``":memory:"`` también funciona (cada
    conexión nueva a ``":memory:"`` sería una base de datos vacía distinta).
    """

    def __init__(self, database: str | Path = ":memory:") -> None:
        self._conn = sqlite3.connect(database, check_same_thread=False)
        self._lock = threading.Lock()
        with self._transaction() as conn:
            conn.execute(_SCHEMA)

    def add(self, subscription: Subscription) -> None:
        placeholders = ", ".join("?" for _ in _COLUMNS)
        with self._transaction() as conn:
            conn.execute(
                f"INSERT INTO subscriptions ({', '.join(_COLUMNS)}) VALUES ({placeholders})",
                _to_row(subscription),
            )

    def get(self, subscription_id: SubscriptionId) -> Subscription | None:
        with self._transaction() as conn:
            row = conn.execute(f"{_SELECT} WHERE id = ?", (str(subscription_id),)).fetchone()
        return _from_row(row) if row else None

    def list_all(self) -> list[Subscription]:
        with self._transaction() as conn:
            rows = conn.execute(_SELECT).fetchall()
        return [_from_row(row) for row in rows]

    def update(self, subscription: Subscription) -> None:
        id_, *values = _to_row(subscription)
        assignments = ", ".join(f"{column} = ?" for column in _COLUMNS[1:])
        with self._transaction() as conn:
            conn.execute(
                f"UPDATE subscriptions SET {assignments} WHERE id = ?", (*values, id_)
            )

    def delete(self, subscription_id: SubscriptionId) -> bool:
        with self._transaction() as conn:
            cursor = conn.execute(
                "DELETE FROM subscriptions WHERE id = ?", (str(subscription_id),)
            )
        return cursor.rowcount > 0

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    @contextmanager
    def _transaction(self) -> Iterator[sqlite3.Connection]:
        # ``with conn`` hace commit al salir sin error y rollback si hay excepción.
        with self._lock, self._conn:
            yield self._conn


def _to_row(s: Subscription) -> tuple[object, ...]:
    return (
        str(s.id),
        s.name,
        str(s.amount),
        s.currency,
        s.billing_cycle.value,
        s.next_billing_date.isoformat(),
        s.reminder_days_before,
        s.category,
        s.source.value,
        int(s.active),
    )


def _from_row(row: tuple[object, ...]) -> Subscription:
    (id_, name, amount, currency, cycle, next_billing, reminder, category, source, active) = row
    return Subscription(
        id=SubscriptionId(uuid.UUID(str(id_))),
        name=str(name),
        amount=Decimal(str(amount)),
        currency=str(currency),
        billing_cycle=BillingCycle(cycle),
        next_billing_date=date.fromisoformat(str(next_billing)),
        reminder_days_before=int(reminder),  # type: ignore[call-overload]
        category=None if category is None else str(category),
        source=SubscriptionSource(source),
        active=bool(active),
    )
