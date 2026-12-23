"""Casos de uso. Reciben los puertos por inyección de dependencias."""

from __future__ import annotations

import dataclasses
from calendar import monthrange
from collections import defaultdict
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from typing import Any

from application.ports import EmailNotifier, NewSubscription, SubscriptionRepository
from domain.models import Subscription, SubscriptionId, new_subscription_id
from domain.schedule import billing_dates_between, due_for_reminder, reminder_target_date

# Campos que un cliente puede cambiar: todos menos la identidad.
UPDATABLE_FIELDS = frozenset(f.name for f in dataclasses.fields(NewSubscription))


class SubscriptionNotFoundError(LookupError):
    """No existe ninguna suscripción con ese ``id``."""

    def __init__(self, subscription_id: SubscriptionId) -> None:
        super().__init__(f"subscription {subscription_id} not found")
        self.subscription_id = subscription_id


class AddSubscription:
    def __init__(
        self,
        repository: SubscriptionRepository,
        id_factory: Callable[[], SubscriptionId] = new_subscription_id,
    ) -> None:
        self._repository = repository
        self._id_factory = id_factory

    def execute(self, data: NewSubscription) -> Subscription:
        fields = {f.name: getattr(data, f.name) for f in dataclasses.fields(data)}
        subscription = Subscription(id=self._id_factory(), **fields)
        self._repository.add(subscription)
        return subscription


class ListSubscriptions:
    def __init__(self, repository: SubscriptionRepository) -> None:
        self._repository = repository

    def execute(self, *, active_only: bool = False) -> list[Subscription]:
        subscriptions = self._repository.list_all()
        if active_only:
            subscriptions = [s for s in subscriptions if s.active]
        return sorted(subscriptions, key=lambda s: (s.next_billing_date, s.name))


class UpdateSubscription:
    def __init__(self, repository: SubscriptionRepository) -> None:
        self._repository = repository

    def execute(
        self, subscription_id: SubscriptionId, changes: Mapping[str, Any]
    ) -> Subscription:
        """Aplica una actualización parcial. Las invariantes del dominio se revalidan."""
        unknown = set(changes) - UPDATABLE_FIELDS
        if unknown:
            raise ValueError(f"fields cannot be updated: {sorted(unknown)}")
        current = self._repository.get(subscription_id)
        if current is None:
            raise SubscriptionNotFoundError(subscription_id)
        updated = dataclasses.replace(current, **changes)
        self._repository.update(updated)
        return updated


class DeleteSubscription:
    def __init__(self, repository: SubscriptionRepository) -> None:
        self._repository = repository

    def execute(self, subscription_id: SubscriptionId) -> None:
        if not self._repository.delete(subscription_id):
            raise SubscriptionNotFoundError(subscription_id)


@dataclass(frozen=True, slots=True)
class BillingCalendar:
    """Cobros proyectados de un mes.

    ``days`` va ordenado por fecha y solo incluye días con cobros; dentro de cada día
    las suscripciones van por nombre. ``totals`` suma los importes del mes por moneda.
    """

    year: int
    month: int
    days: dict[date, list[Subscription]]
    totals: dict[str, Decimal]


class GetBillingCalendar:
    def __init__(self, repository: SubscriptionRepository) -> None:
        self._repository = repository

    def execute(self, year: int, month: int) -> BillingCalendar:
        start = date(year, month, 1)
        end = date(year, month, monthrange(year, month)[1])
        days: defaultdict[date, list[Subscription]] = defaultdict(list)
        totals: defaultdict[str, Decimal] = defaultdict(Decimal)
        for subscription in self._repository.list_all():
            if not subscription.active:
                continue
            for billing_date in billing_dates_between(
                subscription.next_billing_date, subscription.billing_cycle, start, end
            ):
                days[billing_date].append(subscription)
                totals[subscription.currency] += subscription.amount
        return BillingCalendar(
            year=year,
            month=month,
            days={d: sorted(days[d], key=lambda s: s.name) for d in sorted(days)},
            totals=dict(sorted(totals.items())),
        )


@dataclass(frozen=True, slots=True)
class ReminderRunResult:
    sent: list[SubscriptionId] = field(default_factory=list)
    failed: list[SubscriptionId] = field(default_factory=list)


class ProcessDueReminders:
    def __init__(
        self, repository: SubscriptionRepository, notifier: EmailNotifier
    ) -> None:
        self._repository = repository
        self._notifier = notifier

    def execute(self, today: date) -> ReminderRunResult:
        result = ReminderRunResult()
        for subscription in due_for_reminder(self._repository.list_all(), today):
            try:
                self._notifier.send_reminder(
                    subscription, reminder_target_date(subscription, today)
                )
            except Exception:
                # Un correo fallido no debe impedir el resto de recordatorios del día.
                result.failed.append(subscription.id)
            else:
                result.sent.append(subscription.id)
        return result
