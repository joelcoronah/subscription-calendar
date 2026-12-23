"""``EmailNotifier`` provisional: escribe el recordatorio en consola en vez de enviarlo.

Se sustituirá por un adaptador SMTP real.
"""

from __future__ import annotations

import sys
from datetime import date
from typing import TextIO

from domain.models import Subscription


class ConsoleEmailNotifier:
    def __init__(self, stream: TextIO | None = None) -> None:
        self._stream = stream

    def send_reminder(self, subscription: Subscription, billing_date: date) -> None:
        stream = self._stream or sys.stdout
        print(
            f"[reminder] {subscription.name}: {subscription.amount} {subscription.currency}"
            f" se cobra el {billing_date.isoformat()} (id={subscription.id})",
            file=stream,
            flush=True,
        )
