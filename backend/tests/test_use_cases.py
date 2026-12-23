import uuid
from datetime import date
from decimal import Decimal

import pytest

from application.ports import NewSubscription
from application.use_cases import (
    AddSubscription,
    DeleteSubscription,
    GetBillingCalendar,
    ListSubscriptions,
    ProcessDueReminders,
    SubscriptionNotFoundError,
    UpdateSubscription,
)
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


class TestUpdateSubscription:
    def test_applies_partial_changes_and_persists(self) -> None:
        sub = make_subscription(name="Netflix", amount=Decimal("9.99"), category="video")
        repo = InMemorySubscriptionRepository([sub])

        updated = UpdateSubscription(repo).execute(
            sub.id, {"amount": Decimal("12.99"), "category": None}
        )

        assert updated.amount == Decimal("12.99")
        assert updated.category is None
        assert updated.name == "Netflix"
        assert repo.get(sub.id) == updated

    def test_revalidates_invariants_and_keeps_original(self) -> None:
        sub = make_subscription()
        repo = InMemorySubscriptionRepository([sub])

        with pytest.raises(InvalidSubscriptionError):
            UpdateSubscription(repo).execute(sub.id, {"currency": "euro"})

        assert repo.get(sub.id) == sub

    def test_missing_subscription(self) -> None:
        with pytest.raises(SubscriptionNotFoundError):
            UpdateSubscription(InMemorySubscriptionRepository()).execute(FIXED_ID, {"name": "X"})

    @pytest.mark.parametrize("field", ["id", "unknown"])
    def test_rejects_non_updatable_fields(self, field: str) -> None:
        sub = make_subscription()

        with pytest.raises(ValueError, match=field):
            UpdateSubscription(InMemorySubscriptionRepository([sub])).execute(sub.id, {field: 1})


class TestDeleteSubscription:
    def test_removes_subscription(self) -> None:
        sub = make_subscription()
        repo = InMemorySubscriptionRepository([sub])

        DeleteSubscription(repo).execute(sub.id)

        assert repo.get(sub.id) is None

    def test_missing_subscription(self) -> None:
        with pytest.raises(SubscriptionNotFoundError):
            DeleteSubscription(InMemorySubscriptionRepository()).execute(FIXED_ID)


class TestGetBillingCalendar:
    def test_groups_charges_by_day_with_totals_per_currency(self) -> None:
        netflix = make_subscription(name="Netflix", amount=Decimal("9.99"), next_billing_date=date(2026, 1, 15))
        hbo = make_subscription(name="HBO", amount=Decimal("5.01"), next_billing_date=date(2026, 1, 15))
        github = make_subscription(
            name="GitHub", amount=Decimal("4"), currency="USD", next_billing_date=date(2026, 1, 3)
        )
        repo = InMemorySubscriptionRepository([netflix, hbo, github])

        calendar = GetBillingCalendar(repo).execute(2026, 1)

        assert (calendar.year, calendar.month) == (2026, 1)
        assert calendar.days == {date(2026, 1, 3): [github], date(2026, 1, 15): [hbo, netflix]}
        assert calendar.totals == {"EUR": Decimal("15.00"), "USD": Decimal("4")}

    def test_projects_weekly_and_stale_anchors_into_month(self) -> None:
        weekly = make_subscription(
            name="Gym", amount=Decimal("10"), billing_cycle=BillingCycle.WEEKLY,
            next_billing_date=date(2026, 1, 26),
        )
        monthly = make_subscription(name="Netflix", next_billing_date=date(2025, 12, 31))
        repo = InMemorySubscriptionRepository([weekly, monthly])

        calendar = GetBillingCalendar(repo).execute(2026, 2)

        assert list(calendar.days) == [
            date(2026, 2, 2), date(2026, 2, 9), date(2026, 2, 16), date(2026, 2, 23),
            date(2026, 2, 28),  # 31-dic recortado a fin de febrero
        ]
        assert calendar.totals == {"EUR": Decimal("49.99")}

    def test_ignores_inactive_and_out_of_month(self) -> None:
        inactive = make_subscription(next_billing_date=date(2026, 1, 15), active=False)
        future = make_subscription(next_billing_date=date(2026, 3, 1))
        repo = InMemorySubscriptionRepository([inactive, future])

        calendar = GetBillingCalendar(repo).execute(2026, 1)

        assert calendar.days == {} and calendar.totals == {}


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
