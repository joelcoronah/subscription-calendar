"""Contrato de ``SubscriptionRepository`` contra SQLite real (memoria y fichero).

El fake en memoria corre los mismos tests, así se garantiza que ambos se comportan igual.
"""

import sqlite3
from collections.abc import Iterator
from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest

from application.ports import SubscriptionRepository
from domain.models import BillingCycle, SubscriptionSource, new_subscription_id
from fakes import InMemorySubscriptionRepository, make_subscription
from infrastructure.db import SQLiteSubscriptionRepository


@pytest.fixture(params=["sqlite-memory", "sqlite-file", "fake"])
def repo(request: pytest.FixtureRequest, tmp_path: Path) -> Iterator[SubscriptionRepository]:
    match request.param:
        case "sqlite-memory":
            sqlite_repo = SQLiteSubscriptionRepository(":memory:")
        case "sqlite-file":
            sqlite_repo = SQLiteSubscriptionRepository(tmp_path / "subs.db")
        case _:
            yield InMemorySubscriptionRepository()
            return
    yield sqlite_repo
    sqlite_repo.close()


class TestRepositoryContract:
    def test_round_trips_every_field(self, repo: SubscriptionRepository) -> None:
        sub = make_subscription(
            name="Adobe",
            amount=Decimal("59.990"),
            currency="USD",
            billing_cycle=BillingCycle.YEARLY,
            next_billing_date=date(2028, 2, 29),
            reminder_days_before=0,
            category="software",
            source=SubscriptionSource.GMAIL,
            active=False,
        )

        repo.add(sub)
        loaded = repo.get(sub.id)

        assert loaded == sub
        assert str(loaded.amount) == "59.990"  # sin pasar por float
        assert isinstance(loaded.billing_cycle, BillingCycle)

    def test_null_category(self, repo: SubscriptionRepository) -> None:
        sub = make_subscription(category=None)
        repo.add(sub)

        assert repo.get(sub.id).category is None

    def test_get_missing_returns_none(self, repo: SubscriptionRepository) -> None:
        assert repo.get(new_subscription_id()) is None

    def test_list_all(self, repo: SubscriptionRepository) -> None:
        a, b = make_subscription(name="A"), make_subscription(name="B")
        repo.add(a)
        repo.add(b)

        assert sorted(repo.list_all(), key=lambda s: s.name) == [a, b]

    def test_update_replaces_existing(self, repo: SubscriptionRepository) -> None:
        sub = make_subscription(name="Old", amount=Decimal("1"))
        other = make_subscription(name="Untouched")
        repo.add(sub)
        repo.add(other)
        changed = make_subscription(id=sub.id, name="New", amount=Decimal("2.50"), active=False)

        repo.update(changed)

        assert repo.get(sub.id) == changed
        assert repo.get(other.id) == other

    def test_update_missing_is_noop(self, repo: SubscriptionRepository) -> None:
        repo.update(make_subscription())

        assert list(repo.list_all()) == []

    def test_delete(self, repo: SubscriptionRepository) -> None:
        sub = make_subscription()
        repo.add(sub)

        assert repo.delete(sub.id) is True
        assert repo.get(sub.id) is None
        assert repo.delete(sub.id) is False


class TestSQLiteSpecifics:
    def test_creates_table_and_persists_across_instances(self, tmp_path: Path) -> None:
        db = tmp_path / "subs.db"
        sub = make_subscription()
        first = SQLiteSubscriptionRepository(db)
        first.add(sub)
        first.close()

        second = SQLiteSubscriptionRepository(db)  # la tabla ya existe: no debe fallar
        try:
            assert second.get(sub.id) == sub
        finally:
            second.close()

    def test_duplicate_id_is_rejected(self) -> None:
        repo = SQLiteSubscriptionRepository()
        sub = make_subscription()
        repo.add(sub)

        with pytest.raises(sqlite3.IntegrityError):
            repo.add(sub)
        assert repo.list_all() == [sub]
