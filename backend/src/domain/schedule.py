"""Reglas de calendario de cobros. Funciones puras, sin E/S ni reloj."""

from __future__ import annotations

from calendar import monthrange
from collections.abc import Iterable, Iterator
from datetime import date, timedelta

from domain.models import BillingCycle, Subscription


def add_months(start: date, months: int, *, anchor_day: int | None = None) -> date:
    """Suma meses recortando al último día si el día no existe en el mes destino.

    ``anchor_day`` es el día "deseado" (por defecto ``start.day``); permite volver a 31
    después de haber pasado por un mes corto (28-feb + 1 mes con anchor 31 → 31-mar).
    """
    day = anchor_day if anchor_day is not None else start.day
    zero_based = start.month - 1 + months
    year, month = start.year + zero_based // 12, zero_based % 12 + 1
    return date(year, month, min(day, monthrange(year, month)[1]))


def advance_billing_date(
    current: date, cycle: BillingCycle, *, anchor_day: int | None = None
) -> date:
    """Fecha del siguiente cobro tras ``current``."""
    return nth_billing_date(current, cycle, 1, anchor_day=anchor_day)


def nth_billing_date(
    anchor: date, cycle: BillingCycle, n: int, *, anchor_day: int | None = None
) -> date:
    """Cobro número ``n`` contando desde ``anchor`` (n=0 es el propio ancla).

    Se calcula desde el ancla y no encadenando ``advance``, así no hay deriva por fin de mes.
    """
    match cycle:
        case BillingCycle.WEEKLY:
            return anchor + timedelta(weeks=n)
        case BillingCycle.MONTHLY:
            return add_months(anchor, n, anchor_day=anchor_day)
        case BillingCycle.YEARLY:
            return add_months(anchor, 12 * n, anchor_day=anchor_day)


def billing_dates_between(
    anchor: date, cycle: BillingCycle, start: date, end: date
) -> Iterator[date]:
    """Cobros proyectados desde ``anchor`` que caen en ``[start, end]`` (ambos inclusive)."""
    n = 0
    while (current := nth_billing_date(anchor, cycle, n)) <= end:
        if current >= start:
            yield current
        n += 1


def reminder_target_date(subscription: Subscription, today: date) -> date:
    """Fecha de cobro sobre la que avisaría un recordatorio enviado ``today``."""
    return today + timedelta(days=subscription.reminder_days_before)


def is_reminder_due(subscription: Subscription, today: date) -> bool:
    if not subscription.active:
        return False
    target = reminder_target_date(subscription, today)
    return any(
        billing_dates_between(
            subscription.next_billing_date, subscription.billing_cycle, target, target
        )
    )


def due_for_reminder(
    subscriptions: Iterable[Subscription], today: date
) -> list[Subscription]:
    """Suscripciones activas cuyo recordatorio toca ``today``."""
    return [s for s in subscriptions if is_reminder_due(s, today)]
