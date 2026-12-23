"""Puertos: contratos que la infraestructura debe implementar."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Protocol

from domain.models import BillingCycle, Subscription, SubscriptionId, SubscriptionSource


@dataclass(frozen=True, slots=True, kw_only=True)
class NewSubscription:
    """Datos de una suscripción aún sin identidad (entrada de API o de una fuente externa)."""

    name: str
    amount: Decimal
    currency: str
    billing_cycle: BillingCycle
    next_billing_date: date
    reminder_days_before: int = 3
    category: str | None = None
    source: SubscriptionSource = SubscriptionSource.MANUAL
    active: bool = True


class SubscriptionRepository(Protocol):
    def add(self, subscription: Subscription) -> None: ...

    def get(self, subscription_id: SubscriptionId) -> Subscription | None: ...

    def list_all(self) -> Sequence[Subscription]: ...

    def update(self, subscription: Subscription) -> None:
        """Reemplaza la suscripción existente con el mismo ``id``."""
        ...

    def delete(self, subscription_id: SubscriptionId) -> bool:
        """Elimina la suscripción. Devuelve ``False`` si no existía."""
        ...


class EmailNotifier(Protocol):
    def send_reminder(self, subscription: Subscription, billing_date: date) -> None:
        """Avisa del cobro de ``subscription`` previsto para ``billing_date``."""
        ...


class AccountSyncSource(Protocol):
    def fetch_subscriptions(self) -> Sequence[NewSubscription]:
        """Suscripciones detectadas en una cuenta externa (p. ej. recibos en Gmail)."""
        ...
