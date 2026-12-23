"""Implementaciones en memoria de los puertos, para tests."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Any

from domain.models import BillingCycle, Subscription, SubscriptionId, new_subscription_id


class InMemorySubscriptionRepository:
    def __init__(self, subscriptions: list[Subscription] | None = None) -> None:
        self._items: dict[SubscriptionId, Subscription] = {
            s.id: s for s in subscriptions or []
        }

    def add(self, subscription: Subscription) -> None:
        self._items[subscription.id] = subscription

    def get(self, subscription_id: SubscriptionId) -> Subscription | None:
        return self._items.get(subscription_id)

    def list_all(self) -> list[Subscription]:
        return list(self._items.values())

    def update(self, subscription: Subscription) -> None:
        if subscription.id in self._items:
            self._items[subscription.id] = subscription

    def delete(self, subscription_id: SubscriptionId) -> bool:
        return self._items.pop(subscription_id, None) is not None


class RecordingEmailNotifier:
    """Guarda los envíos; puede fallar para nombres concretos."""

    def __init__(self, fail_for: set[str] | None = None) -> None:
        self.sent: list[tuple[Subscription, date]] = []
        self._fail_for = fail_for or set()

    def send_reminder(self, subscription: Subscription, billing_date: date) -> None:
        if subscription.name in self._fail_for:
            raise ConnectionError("SMTP down")
        self.sent.append((subscription, billing_date))


def make_subscription(**overrides: Any) -> Subscription:
    defaults: dict[str, Any] = {
        "id": new_subscription_id(),
        "name": "Netflix",
        "amount": Decimal("9.99"),
        "currency": "EUR",
        "billing_cycle": BillingCycle.MONTHLY,
        "next_billing_date": date(2026, 1, 15),
    }
    return Subscription(**(defaults | overrides))
