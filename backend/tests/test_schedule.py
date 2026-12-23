from datetime import date

import pytest

from domain.models import BillingCycle
from domain.schedule import (
    add_months,
    advance_billing_date,
    billing_dates_between,
    due_for_reminder,
    is_reminder_due,
)
from fakes import make_subscription

M, Y, W = BillingCycle.MONTHLY, BillingCycle.YEARLY, BillingCycle.WEEKLY


@pytest.mark.parametrize(
    ("current", "cycle", "expected"),
    [
        (date(2026, 3, 15), M, date(2026, 4, 15)),
        (date(2026, 1, 31), M, date(2026, 2, 28)),  # fin de mes, año normal
        (date(2028, 1, 31), M, date(2028, 2, 29)),  # fin de mes, bisiesto
        (date(2026, 3, 31), M, date(2026, 4, 30)),
        (date(2026, 12, 10), M, date(2027, 1, 10)),  # cambio de año
        (date(2026, 6, 1), Y, date(2027, 6, 1)),
        (date(2028, 2, 29), Y, date(2029, 2, 28)),  # 29-feb anual
        (date(2026, 12, 28), W, date(2027, 1, 4)),
    ],
)
def test_advance_billing_date(current: date, cycle: BillingCycle, expected: date) -> None:
    assert advance_billing_date(current, cycle) == expected


def test_anchor_day_recovers_after_short_month() -> None:
    assert advance_billing_date(date(2026, 2, 28), M, anchor_day=31) == date(2026, 3, 31)


def test_add_months_handles_negative_offsets() -> None:
    assert add_months(date(2026, 3, 31), -1) == date(2026, 2, 28)


def test_projection_from_anchor_does_not_drift() -> None:
    dates = list(billing_dates_between(date(2026, 1, 31), M, date(2026, 1, 1), date(2026, 5, 31)))

    assert dates == [
        date(2026, 1, 31),
        date(2026, 2, 28),
        date(2026, 3, 31),
        date(2026, 4, 30),
        date(2026, 5, 31),
    ]


def test_yearly_leap_day_returns_to_29_on_next_leap_year() -> None:
    dates = list(billing_dates_between(date(2024, 2, 29), Y, date(2024, 1, 1), date(2028, 12, 31)))

    assert dates[1] == date(2025, 2, 28)
    assert dates[-1] == date(2028, 2, 29)


def test_projection_ignores_dates_before_anchor() -> None:
    assert list(billing_dates_between(date(2026, 5, 1), W, date(2026, 4, 1), date(2026, 5, 10))) == [
        date(2026, 5, 1),
        date(2026, 5, 8),
    ]


class TestReminders:
    today = date(2026, 1, 12)

    def test_due_when_billing_is_exactly_n_days_ahead(self) -> None:
        sub = make_subscription(next_billing_date=date(2026, 1, 15), reminder_days_before=3)

        assert is_reminder_due(sub, self.today)

    @pytest.mark.parametrize("billing", [date(2026, 1, 14), date(2026, 1, 16)])
    def test_not_due_on_other_days(self, billing: date) -> None:
        sub = make_subscription(next_billing_date=billing, reminder_days_before=3)

        assert not is_reminder_due(sub, self.today)

    def test_zero_days_means_same_day(self) -> None:
        sub = make_subscription(next_billing_date=self.today, reminder_days_before=0)

        assert is_reminder_due(sub, self.today)

    def test_inactive_never_due(self) -> None:
        sub = make_subscription(next_billing_date=date(2026, 1, 15), active=False)

        assert not is_reminder_due(sub, self.today)

    def test_uses_projected_cycle_when_next_billing_date_is_stale(self) -> None:
        sub = make_subscription(next_billing_date=date(2025, 11, 15), billing_cycle=M)

        assert is_reminder_due(sub, self.today)  # 15-nov → 15-dic → 15-ene

    def test_month_end_reminder(self) -> None:
        sub = make_subscription(next_billing_date=date(2026, 1, 31), reminder_days_before=1)

        assert is_reminder_due(sub, date(2026, 2, 27))  # cobro el 28-feb

    def test_due_for_reminder_filters_list(self) -> None:
        due = make_subscription(name="Due", next_billing_date=date(2026, 1, 15))
        later = make_subscription(name="Later", next_billing_date=date(2026, 1, 20))
        inactive = make_subscription(name="Off", next_billing_date=date(2026, 1, 15), active=False)

        assert due_for_reminder([due, later, inactive], self.today) == [due]
