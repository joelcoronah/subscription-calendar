import assert from "node:assert/strict";
import { test } from "node:test";
import { estimateSpend, parseAmountInput, sumByCurrency } from "./money.ts";
import {
  addMonths,
  billingDatesBetween,
  shiftMonth,
  upcomingCharges,
  weekdayIndex,
} from "./schedule.ts";
import type { Subscription } from "./types.ts";

const sub = (overrides: Partial<Subscription>): Subscription => ({
  id: "1",
  name: "Netflix",
  amount: "10.00",
  currency: "EUR",
  billing_cycle: "monthly",
  next_billing_date: "2026-01-15",
  reminder_days_before: 3,
  category: null,
  source: "manual",
  active: true,
  ...overrides,
});

// Mismos casos que backend/tests/test_schedule.py
test("recorta al último día del mes sin derivar", () => {
  assert.deepEqual(billingDatesBetween("2026-01-31", "monthly", "2026-01-01", "2026-05-31"), [
    "2026-01-31",
    "2026-02-28",
    "2026-03-31",
    "2026-04-30",
    "2026-05-31",
  ]);
  assert.equal(addMonths("2028-01-31", 1), "2028-02-29");
  assert.equal(addMonths("2026-12-10", 1), "2027-01-10");
});

test("el 29 de febrero anual vuelve al 29 en el siguiente bisiesto", () => {
  const dates = billingDatesBetween("2024-02-29", "yearly", "2024-01-01", "2028-12-31");
  assert.equal(dates[1], "2025-02-28");
  assert.equal(dates.at(-1), "2028-02-29");
});

test("no proyecta cobros anteriores al ancla", () => {
  assert.deepEqual(billingDatesBetween("2026-05-01", "weekly", "2026-04-01", "2026-05-10"), [
    "2026-05-01",
    "2026-05-08",
  ]);
});

test("navega entre meses cambiando de año", () => {
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
});

test("la semana empieza en lunes", () => {
  assert.equal(weekdayIndex("2026-12-21"), 0);
  assert.equal(weekdayIndex("2026-12-27"), 6);
});

test("próximos cobros: proyecta anclas pasadas, incluye hoy y omite inactivas", () => {
  const charges = upcomingCharges(
    [
      sub({ id: "a", name: "A", next_billing_date: "2025-11-15" }),
      sub({ id: "b", name: "B", next_billing_date: "2026-01-12", billing_cycle: "weekly" }),
      sub({ id: "c", name: "C", active: false }),
    ],
    "2026-01-12",
    3,
  );
  assert.deepEqual(
    charges.map((c) => [c.date, c.subscription.id]),
    [
      ["2026-01-12", "b"],
      ["2026-01-15", "a"],
      ["2026-01-19", "b"],
    ],
  );
});

test("suma sin errores de coma flotante y separa monedas", () => {
  assert.deepEqual(
    sumByCurrency([
      { amount: "0.10", currency: "EUR" },
      { amount: "0.20", currency: "EUR" },
      { amount: "5", currency: "USD" },
    ]),
    { EUR: "0.30", USD: "5.00" },
  );
});

test("estima gasto mensual y anual según el ciclo", () => {
  assert.deepEqual(
    estimateSpend([
      sub({ amount: "10.00" }),
      sub({ amount: "120.00", billing_cycle: "yearly" }),
      sub({ amount: "3.00", billing_cycle: "weekly" }),
      sub({ amount: "99.00", active: false }),
    ]),
    [{ currency: "EUR", monthly: "33.00", yearly: "396.00" }],
  );
});

test("valida el importe escrito a mano", () => {
  assert.equal(parseAmountInput(" 9,99 "), "9.99");
  assert.equal(parseAmountInput("0"), "0");
  for (const bad of ["", "-1", "1.234,50", "abc", "1e3"]) assert.equal(parseAmountInput(bad), null);
});
