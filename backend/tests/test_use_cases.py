import uuid
from datetime import date
from decimal import Decimal

import pytest

from application.ports import NewSubscription
from application.use_cases import AddSubscription, ListSubscriptions, ProcessDueReminders
from domain.models import (
    BillingCycle,
    InvalidSubscriptionError,
    SubscriptionId,
    SubscriptionSource,
)
from fakes import InMemorySubscriptionRepository, RecordingEmailNotifier, make_subscription

FIXED_ID = SubscriptionId(uuid.UUID("00000000-0000-0000-0000-000000000001"))


def new_spotify(**overrides) -> NewSubscription:
    data = {
        "name": "Spotify",
        "amount": Decimal("10.99"),
        "currency": "EUR",
        "billing_cycle": BillingCycle.MONTHLY,
        "next_billing_date": date(2026, 2, 1),
        "category": "music",
    }
    return NewSubscription(**(data | overrides))


class TestAddSubscription:
    def test_assigns_id_and_persists(self) -> None:
        repo = InMemorySubscriptionRepository()

        created = AddSubscription(repo, id_factory=lambda: FIXED_ID).execute(new_spotify())

        assert created.id == FIXED_ID
        assert created.name == "Spotify"
        assert created.category == "music"
        assert created.source is SubscriptionSource.MANUAL
        assert repo.get(FIXED_ID) == created

    def test_keeps_source_from_input(self) -> None:
        repo = InMemorySubscriptionRepository()

        created = AddSubscription(repo).execute(new_spotify(source=SubscriptionSource.GMAIL))

        assert created.source is SubscriptionSource.GMAIL

    def test_invalid_data_is_not_persisted(self) -> None:
        repo = InMemorySubscriptionRepository()

        with pytest.raises(InvalidSubscriptionError):
            AddSubscription(repo).execute(new_spotify(currency="euros"))

        assert repo.list_all() == []


class TestListSubscriptions:
    def test_sorted_by_next_billing_date_then_name(self) -> None:
        b = make_subscription(name="B", next_billing_date=date(2026, 1, 10))
        a = make_subscription(name="A", next_billing_date=date(2026, 1, 10))
        early = make_subscription(name="Z", next_billing_date=date(2026, 1, 1))
        repo = InMemorySubscriptionRepository([b, a, early])

        assert ListSubscriptions(repo).execute() == [early, a, b]

    def test_active_only(self) -> None:
        on = make_subscription(name="On")
        off = make_subscription(name="Off", active=False)
        repo = InMemorySubscriptionRepository([on, off])

        assert ListSubscriptions(repo).execute(active_only=True) == [on]
        assert len(ListSubscriptions(repo).execute()) == 2


class TestProcessDueReminders:
    today = date(2026, 1, 12)

    def test_notifies_only_due_subscriptions_with_billing_date(self) -> None:
        due = make_subscription(name="Due", next_billing_date=date(2026, 1, 15))
        not_due = make_subscription(name="Later", next_billing_date=date(2026, 1, 20))
        inactive = make_subscription(name="Off", next_billing_date=date(2026, 1, 15), active=False)
        notifier = RecordingEmailNotifier()
        use_case = ProcessDueReminders(InMemorySubscriptionRepository([due, not_due, inactive]), notifier)

        result = use_case.execute(self.today)

        assert notifier.sent == [(due, date(2026, 1, 15))]
        assert result.sent == [due.id]
        assert result.failed == []

    def test_failure_does_not_stop_other_reminders(self) -> None:
        broken = make_subscription(name="Broken", next_billing_date=date(2026, 1, 15))
        ok = make_subscription(name="Ok", next_billing_date=date(2026, 1, 15))
        notifier = RecordingEmailNotifier(fail_for={"Broken"})
        use_case = ProcessDueReminders(InMemorySubscriptionRepository([broken, ok]), notifier)

        result = use_case.execute(self.today)

        assert result.failed == [broken.id]
        assert result.sent == [ok.id]
        assert [s for s, _ in notifier.sent] == [ok]

    def test_nothing_due(self) -> None:
        notifier = RecordingEmailNotifier()

        result = ProcessDueReminders(InMemorySubscriptionRepository(), notifier).execute(self.today)

        assert result.sent == [] and result.failed == []
        assert notifier.sent == []
