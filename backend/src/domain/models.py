"""Entidades del dominio. Solo biblioteca estándar."""

from __future__ import annotations

import re
import uuid
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from enum import StrEnum
from typing import NewType

SubscriptionId = NewType("SubscriptionId", uuid.UUID)

_CURRENCY_RE = re.compile(r"^[A-Z]{3}$")


def new_subscription_id() -> SubscriptionId:
    return SubscriptionId(uuid.uuid4())


class BillingCycle(StrEnum):
    WEEKLY = "weekly"
    MONTHLY = "monthly"
    YEARLY = "yearly"


class SubscriptionSource(StrEnum):
    MANUAL = "manual"
    GMAIL = "gmail"


class InvalidSubscriptionError(ValueError):
    """Los datos violan una invariante del dominio."""


@dataclass(frozen=True, slots=True, kw_only=True)
class Subscription:
    id: SubscriptionId
    name: str
    amount: Decimal
    currency: str
    billing_cycle: BillingCycle
    next_billing_date: date
    reminder_days_before: int = 3
    category: str | None = None
    source: SubscriptionSource = SubscriptionSource.MANUAL
    active: bool = True

    def __post_init__(self) -> None:
        if not self.name.strip():
            raise InvalidSubscriptionError("name must not be empty")
        if not isinstance(self.amount, Decimal) or not self.amount.is_finite():
            raise InvalidSubscriptionError("amount must be a finite Decimal")
        if self.amount < 0:
            raise InvalidSubscriptionError("amount must be >= 0")
        if not _CURRENCY_RE.match(self.currency):
            raise InvalidSubscriptionError(
                "currency must be a 3-letter uppercase ISO 4217 code"
            )
        if self.reminder_days_before < 0:
            raise InvalidSubscriptionError("reminder_days_before must be >= 0")
