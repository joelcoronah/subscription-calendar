"""Casos de uso. Reciben los puertos por inyección de dependencias."""

from __future__ import annotations

import dataclasses
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date

from application.ports import EmailNotifier, NewSubscription, SubscriptionRepository
from domain.models import Subscription, SubscriptionId, new_subscription_id
from domain.schedule import due_for_reminder, reminder_target_date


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
