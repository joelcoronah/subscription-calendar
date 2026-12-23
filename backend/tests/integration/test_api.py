"""Tests de integración HTTP: FastAPI -> casos de uso -> SQLite (fichero temporal)."""

import io
import uuid
from collections.abc import Iterator
from datetime import date
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from fakes import RecordingEmailNotifier, make_subscription
from infrastructure.api.app import create_app
from infrastructure.notifications import ConsoleEmailNotifier

TODAY = date(2026, 1, 12)


@pytest.fixture
def notifier() -> RecordingEmailNotifier:
    return RecordingEmailNotifier(fail_for={"Broken"})


@pytest.fixture
def client(tmp_path: Path, notifier: RecordingEmailNotifier) -> Iterator[TestClient]:
    app = create_app(database=tmp_path / "api.db", notifier=notifier, today=lambda: TODAY)
    with TestClient(app) as test_client:
        yield test_client


def payload(**overrides: Any) -> dict[str, Any]:
    return {
        "name": "Netflix",
        "amount": "9.99",
        "currency": "EUR",
        "billing_cycle": "monthly",
        "next_billing_date": "2026-01-15",
        "category": "streaming",
    } | overrides


def create(client: TestClient, **overrides: Any) -> dict[str, Any]:
    response = client.post("/subscriptions", json=payload(**overrides))
    assert response.status_code == 201, response.text
    return response.json()


class TestCreateAndList:
    def test_create_returns_201_with_server_assigned_id_and_defaults(self, client: TestClient) -> None:
        body = create(client)

        uuid.UUID(body["id"])
        assert body | {"id": None} == {
            "id": None,
            "name": "Netflix",
            "amount": "9.99",
            "currency": "EUR",
            "billing_cycle": "monthly",
            "next_billing_date": "2026-01-15",
            "reminder_days_before": 3,
            "category": "streaming",
            "source": "manual",
            "active": True,
        }

    def test_amount_keeps_decimal_precision(self, client: TestClient) -> None:
        assert create(client, amount="0.10")["amount"] == "0.10"

    def test_list_sorted_and_filtered_by_active(self, client: TestClient) -> None:
        create(client, name="Later", next_billing_date="2026-02-01")
        create(client, name="Sooner", next_billing_date="2026-01-05")
        create(client, name="Paused", active=False)

        all_names = [s["name"] for s in client.get("/subscriptions").json()]
        active = [s["name"] for s in client.get("/subscriptions", params={"active": "true"}).json()]
        inactive = [s["name"] for s in client.get("/subscriptions", params={"active": "false"}).json()]

        assert all_names == ["Sooner", "Paused", "Later"]
        assert active == ["Sooner", "Later"]
        assert inactive == ["Paused"]

    def test_data_survives_app_restart(self, tmp_path: Path) -> None:
        db = tmp_path / "restart.db"
        with TestClient(create_app(database=db)) as first:
            created = create(first)
        with TestClient(create_app(database=db)) as second:
            assert second.get("/subscriptions").json() == [created]

    @pytest.mark.parametrize(
        "overrides",
        [
            {"currency": "eur"},
            {"amount": "-1"},
            {"amount": "NaN"},
            {"name": "  "},
            {"reminder_days_before": -1},
        ],
        ids=["currency", "negative-amount", "nan", "blank-name", "neg-reminder"],
    )
    def test_domain_validation_errors_are_422(self, client: TestClient, overrides: dict) -> None:
        response = client.post("/subscriptions", json=payload(**overrides))

        assert response.status_code == 422
        assert client.get("/subscriptions").json() == []

    @pytest.mark.parametrize(
        "body",
        [
            payload(amount=9.99),  # número JSON en vez de string
            payload(amount="abc"),
            payload(billing_cycle="daily"),
            payload(id=str(uuid.uuid4())),  # el id lo asigna el servidor
            {"name": "Netflix"},
        ],
        ids=["float-amount", "bad-amount", "bad-cycle", "client-id", "missing-fields"],
    )
    def test_schema_errors_are_422(self, client: TestClient, body: dict) -> None:
        assert client.post("/subscriptions", json=body).status_code == 422


class TestUpdate:
    def test_partial_update(self, client: TestClient) -> None:
        created = create(client)

        response = client.patch(
            f"/subscriptions/{created['id']}", json={"amount": "12.49", "category": None}
        )

        assert response.status_code == 200
        assert response.json() == created | {"amount": "12.49", "category": None}
        assert client.get("/subscriptions").json() == [response.json()]

    def test_missing_is_404(self, client: TestClient) -> None:
        assert client.patch(f"/subscriptions/{uuid.uuid4()}", json={"name": "X"}).status_code == 404

    @pytest.mark.parametrize(
        "body",
        [{"currency": "euro"}, {"name": None}, {"id": str(uuid.uuid4())}, {"amount": 1}],
        ids=["domain-rule", "null-required", "id", "float-amount"],
    )
    def test_invalid_changes_are_422_and_not_persisted(self, client: TestClient, body: dict) -> None:
        created = create(client)

        assert client.patch(f"/subscriptions/{created['id']}", json=body).status_code == 422
        assert client.get("/subscriptions").json() == [created]

    def test_invalid_id_is_422(self, client: TestClient) -> None:
        assert client.patch("/subscriptions/not-a-uuid", json={"name": "X"}).status_code == 422


class TestDelete:
    def test_delete_then_404(self, client: TestClient) -> None:
        created = create(client)

        first = client.delete(f"/subscriptions/{created['id']}")
        second = client.delete(f"/subscriptions/{created['id']}")

        assert first.status_code == 204
        assert first.content == b""
        assert second.status_code == 404
        assert client.get("/subscriptions").json() == []


class TestCalendar:
    def test_groups_by_day_with_totals_per_currency(self, client: TestClient) -> None:
        netflix = create(client, name="Netflix", amount="9.99", next_billing_date="2026-01-31")
        gym = create(
            client, name="Gym", amount="10", billing_cycle="weekly", next_billing_date="2026-01-26"
        )
        github = create(
            client, name="GitHub", amount="4.00", currency="USD", next_billing_date="2026-02-28"
        )
        create(client, name="Paused", next_billing_date="2026-02-10", active=False)

        response = client.get("/subscriptions/calendar", params={"month": "2026-02"})

        assert response.status_code == 200

        def charge(sub: dict) -> dict:
            return {k: sub[k] for k in ("name", "amount", "currency")} | {"subscription_id": sub["id"]}

        assert response.json() == {
            "month": "2026-02",
            "days": [
                {"date": "2026-02-02", "charges": [charge(gym)]},
                {"date": "2026-02-09", "charges": [charge(gym)]},
                {"date": "2026-02-16", "charges": [charge(gym)]},
                {"date": "2026-02-23", "charges": [charge(gym)]},
                {"date": "2026-02-28", "charges": [charge(github), charge(netflix)]},
            ],
            "totals": {"EUR": "49.99", "USD": "4.00"},
        }

    def test_empty_month(self, client: TestClient) -> None:
        response = client.get("/subscriptions/calendar", params={"month": "2030-07"})

        assert response.json() == {"month": "2030-07", "days": [], "totals": {}}

    @pytest.mark.parametrize("month", ["2026-13", "2026-1", "202601", "abcd-ef"])
    def test_invalid_month_is_422(self, client: TestClient, month: str) -> None:
        assert client.get("/subscriptions/calendar", params={"month": month}).status_code == 422

    def test_month_is_required(self, client: TestClient) -> None:
        assert client.get("/subscriptions/calendar").status_code == 422


class TestReminders:
    def test_runs_reminders_for_today(
        self, client: TestClient, notifier: RecordingEmailNotifier
    ) -> None:
        due = create(client, name="Due", next_billing_date="2026-01-15")  # 12-ene + 3 días
        broken = create(client, name="Broken", next_billing_date="2026-01-15")
        create(client, name="Later", next_billing_date="2026-01-20")

        response = client.post("/reminders/run")

        assert response.status_code == 200
        assert response.json() == {"date": "2026-01-12", "sent": [due["id"]], "failed": [broken["id"]]}
        assert [(s.name, d) for s, d in notifier.sent] == [("Due", date(2026, 1, 15))]

    def test_console_notifier_is_the_default(self, tmp_path: Path, capsys: pytest.CaptureFixture) -> None:
        app = create_app(database=tmp_path / "console.db", today=lambda: TODAY)
        with TestClient(app) as test_client:
            create(test_client, name="Spotify", amount="10.99", next_billing_date="2026-01-15")

            assert len(test_client.post("/reminders/run").json()["sent"]) == 1

        assert "Spotify: 10.99 EUR se cobra el 2026-01-15" in capsys.readouterr().out


def test_console_notifier_writes_to_stream() -> None:
    stream = io.StringIO()
    ConsoleEmailNotifier(stream).send_reminder(make_subscription(), date(2026, 1, 15))

    assert "Netflix: 9.99 EUR se cobra el 2026-01-15" in stream.getvalue()


class TestCors:
    def test_preflight_allows_frontend_origin(self, client: TestClient) -> None:
        response = client.options(
            "/subscriptions",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "PATCH",
            },
        )

        assert response.status_code == 200
        assert response.headers["access-control-allow-origin"] == "http://localhost:3000"

    def test_other_origins_are_not_allowed(self, client: TestClient) -> None:
        response = client.get("/subscriptions", headers={"Origin": "http://evil.example"})

        assert "access-control-allow-origin" not in response.headers
