"""Schemas HTTP. Solo validan forma y tipos; las reglas de negocio las valida el dominio."""

from __future__ import annotations

import datetime as dt
import uuid
from decimal import Decimal, InvalidOperation
from typing import Annotated, Any, Self

from pydantic import (
    BaseModel,
    ConfigDict,
    PlainSerializer,
    PlainValidator,
    model_validator,
)

from application.ports import NewSubscription
from application.use_cases import BillingCalendar, ReminderRunResult
from domain.models import BillingCycle, Subscription, SubscriptionSource


def _parse_decimal_string(value: Any) -> Decimal:
    # Los importes viajan como string ("9.99"): un número JSON ya pasó por float.
    if not isinstance(value, str):
        raise ValueError('amount must be a decimal string, e.g. "9.99"')
    try:
        return Decimal(value.strip())
    except InvalidOperation:
        raise ValueError('amount must be a decimal string, e.g. "9.99"') from None


# Entrada: solo acepta strings decimales.
DecimalString = Annotated[
    Decimal, PlainValidator(_parse_decimal_string, json_schema_input_type=str)
]
# Salida: se serializa como string.
DecimalOut = Annotated[Decimal, PlainSerializer(str, return_type=str)]


class SubscriptionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    amount: DecimalString
    currency: str
    billing_cycle: BillingCycle
    next_billing_date: dt.date
    reminder_days_before: int = 3
    category: str | None = None
    source: SubscriptionSource = SubscriptionSource.MANUAL
    active: bool = True

    def to_new_subscription(self) -> NewSubscription:
        return NewSubscription(**dict(self))


class SubscriptionUpdate(BaseModel):
    """Actualización parcial: solo se aplican los campos presentes en el cuerpo."""

    model_config = ConfigDict(extra="forbid")

    name: str | None = None
    amount: DecimalString | None = None
    currency: str | None = None
    billing_cycle: BillingCycle | None = None
    next_billing_date: dt.date | None = None
    reminder_days_before: int | None = None
    category: str | None = None
    source: SubscriptionSource | None = None
    active: bool | None = None

    @model_validator(mode="after")
    def _only_category_is_nullable(self) -> Self:
        nulls = sorted(
            name
            for name in self.model_fields_set
            if name != "category" and getattr(self, name) is None
        )
        if nulls:
            raise ValueError(f"fields cannot be null: {nulls}")
        return self

    def changes(self) -> dict[str, Any]:
        return {name: getattr(self, name) for name in self.model_fields_set}


class SubscriptionOut(BaseModel):
    id: uuid.UUID
    name: str
    amount: DecimalOut
    currency: str
    billing_cycle: BillingCycle
    next_billing_date: dt.date
    reminder_days_before: int
    category: str | None
    source: SubscriptionSource
    active: bool

    @classmethod
    def from_domain(cls, s: Subscription) -> SubscriptionOut:
        return cls(
            id=s.id,
            name=s.name,
            amount=s.amount,
            currency=s.currency,
            billing_cycle=s.billing_cycle,
            next_billing_date=s.next_billing_date,
            reminder_days_before=s.reminder_days_before,
            category=s.category,
            source=s.source,
            active=s.active,
        )


class CalendarChargeOut(BaseModel):
    subscription_id: uuid.UUID
    name: str
    amount: DecimalOut
    currency: str


class CalendarDayOut(BaseModel):
    date: dt.date
    charges: list[CalendarChargeOut]


class CalendarOut(BaseModel):
    month: str
    days: list[CalendarDayOut]
    totals: dict[str, DecimalOut]

    @classmethod
    def from_domain(cls, calendar: BillingCalendar) -> CalendarOut:
        return cls(
            month=f"{calendar.year:04d}-{calendar.month:02d}",
            days=[
                CalendarDayOut(
                    date=day,
                    charges=[
                        CalendarChargeOut(
                            subscription_id=s.id, name=s.name, amount=s.amount, currency=s.currency
                        )
                        for s in subscriptions
                    ],
                )
                for day, subscriptions in calendar.days.items()
            ],
            totals=calendar.totals,
        )


class ReminderRunOut(BaseModel):
    date: dt.date
    sent: list[uuid.UUID]
    failed: list[uuid.UUID]

    @classmethod
    def from_domain(cls, today: dt.date, result: ReminderRunResult) -> ReminderRunOut:
        return cls(date=today, sent=list(result.sent), failed=list(result.failed))
