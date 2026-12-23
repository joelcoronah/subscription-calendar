import dataclasses
from decimal import Decimal

import pytest

from domain.models import InvalidSubscriptionError, SubscriptionSource
from fakes import make_subscription


def test_defaults() -> None:
    sub = make_subscription()

    assert sub.reminder_days_before == 3
    assert sub.category is None
    assert sub.source is SubscriptionSource.MANUAL
    assert sub.active is True


def test_is_immutable() -> None:
    sub = make_subscription()

    with pytest.raises(dataclasses.FrozenInstanceError):
        sub.name = "Other"  # type: ignore[misc]


def test_free_trial_amount_is_allowed() -> None:
    assert make_subscription(amount=Decimal("0")).amount == 0


@pytest.mark.parametrize(
    "overrides",
    [
        {"name": "   "},
        {"amount": Decimal("-1")},
        {"amount": Decimal("NaN")},
        {"amount": 9.99},
        {"currency": "eur"},
        {"currency": "EURO"},
        {"reminder_days_before": -1},
    ],
    ids=["blank-name", "negative", "nan", "float", "lowercase", "4-letters", "neg-reminder"],
)
def test_rejects_invalid_data(overrides: dict) -> None:
    with pytest.raises(InvalidSubscriptionError):
        make_subscription(**overrides)
