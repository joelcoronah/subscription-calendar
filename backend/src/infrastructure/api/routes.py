"""Endpoints REST definidos en docs/SPEC.md §2."""

from __future__ import annotations

import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status

from application.use_cases import (
    AddSubscription,
    DeleteSubscription,
    GetBillingCalendar,
    ListSubscriptions,
    ProcessDueReminders,
    UpdateSubscription,
)
from domain.models import SubscriptionId
from infrastructure.api.dependencies import (
    get_add_subscription,
    get_billing_calendar,
    get_delete_subscription,
    get_list_subscriptions,
    get_process_due_reminders,
    get_today,
    get_update_subscription,
)
from infrastructure.api.schemas import (
    CalendarOut,
    ReminderRunOut,
    SubscriptionCreate,
    SubscriptionOut,
    SubscriptionUpdate,
)

router = APIRouter()

MONTH_PATTERN = r"^\d{4}-(0[1-9]|1[0-2])$"


@router.get("/subscriptions", response_model=list[SubscriptionOut], tags=["subscriptions"])
def list_subscriptions(
    use_case: Annotated[ListSubscriptions, Depends(get_list_subscriptions)],
    active: bool | None = None,
) -> list[SubscriptionOut]:
    subscriptions = use_case.execute(active_only=active is True)
    if active is False:
        subscriptions = [s for s in subscriptions if not s.active]
    return [SubscriptionOut.from_domain(s) for s in subscriptions]


@router.post(
    "/subscriptions",
    response_model=SubscriptionOut,
    status_code=status.HTTP_201_CREATED,
    tags=["subscriptions"],
)
def create_subscription(
    body: SubscriptionCreate,
    use_case: Annotated[AddSubscription, Depends(get_add_subscription)],
) -> SubscriptionOut:
    return SubscriptionOut.from_domain(use_case.execute(body.to_new_subscription()))


# Declarada antes de las rutas con ``{subscription_id}`` para que "calendar" no se lea como id.
@router.get("/subscriptions/calendar", response_model=CalendarOut, tags=["calendar"])
def billing_calendar(
    month: Annotated[str, Query(pattern=MONTH_PATTERN, examples=["2026-01"])],
    use_case: Annotated[GetBillingCalendar, Depends(get_billing_calendar)],
) -> CalendarOut:
    year, month_number = (int(part) for part in month.split("-"))
    return CalendarOut.from_domain(use_case.execute(year, month_number))


@router.patch(
    "/subscriptions/{subscription_id}", response_model=SubscriptionOut, tags=["subscriptions"]
)
def update_subscription(
    subscription_id: uuid.UUID,
    body: SubscriptionUpdate,
    use_case: Annotated[UpdateSubscription, Depends(get_update_subscription)],
) -> SubscriptionOut:
    updated = use_case.execute(SubscriptionId(subscription_id), body.changes())
    return SubscriptionOut.from_domain(updated)


@router.delete(
    "/subscriptions/{subscription_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    tags=["subscriptions"],
)
def delete_subscription(
    subscription_id: uuid.UUID,
    use_case: Annotated[DeleteSubscription, Depends(get_delete_subscription)],
) -> Response:
    use_case.execute(SubscriptionId(subscription_id))
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/reminders/run", response_model=ReminderRunOut, tags=["reminders"])
def run_reminders(
    today: Annotated[date, Depends(get_today)],
    use_case: Annotated[ProcessDueReminders, Depends(get_process_due_reminders)],
) -> ReminderRunOut:
    return ReminderRunOut.from_domain(today, use_case.execute(today))
