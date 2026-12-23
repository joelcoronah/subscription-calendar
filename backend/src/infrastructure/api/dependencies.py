"""Cableado FastAPI -> casos de uso -> adaptadores.

Los adaptadores concretos viven en ``app.state`` (los pone ``create_app``); cada
request construye el caso de uso que necesita inyectándole los puertos.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from typing import Annotated

from fastapi import Depends, Request

from application.ports import EmailNotifier, SubscriptionRepository
from application.use_cases import (
    AddSubscription,
    DeleteSubscription,
    GetBillingCalendar,
    ListSubscriptions,
    ProcessDueReminders,
    UpdateSubscription,
)


@dataclass(frozen=True, slots=True)
class Container:
    repository: SubscriptionRepository
    notifier: EmailNotifier
    today: Callable[[], date]


def get_container(request: Request) -> Container:
    return request.app.state.container


ContainerDep = Annotated[Container, Depends(get_container)]


def get_today(container: ContainerDep) -> date:
    return container.today()


def get_add_subscription(container: ContainerDep) -> AddSubscription:
    return AddSubscription(container.repository)


def get_list_subscriptions(container: ContainerDep) -> ListSubscriptions:
    return ListSubscriptions(container.repository)


def get_update_subscription(container: ContainerDep) -> UpdateSubscription:
    return UpdateSubscription(container.repository)


def get_delete_subscription(container: ContainerDep) -> DeleteSubscription:
    return DeleteSubscription(container.repository)


def get_billing_calendar(container: ContainerDep) -> GetBillingCalendar:
    return GetBillingCalendar(container.repository)


def get_process_due_reminders(container: ContainerDep) -> ProcessDueReminders:
    return ProcessDueReminders(container.repository, container.notifier)
