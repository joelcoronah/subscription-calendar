/**
 * Reglas de calendario de docs/SPEC.md, equivalentes a backend/src/domain/schedule.py.
 * Las fechas son strings YYYY-MM-DD (se comparan alfabéticamente) y se opera en UTC,
 * así ni la zona horaria ni el cambio de hora desplazan un cobro de día.
 */
import type { BillingCycle, Subscription } from "./types";

const DAY_MS = 86_400_000;

const pad = (n: number, length = 2) => String(n).padStart(length, "0");

function toUtc(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

export function todayIso(now = new Date()): string {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addDays(date: string, days: number): string {
  return new Date(toUtc(date).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / DAY_MS);
}

/** 0 = lunes … 6 = domingo. */
export function weekdayIndex(date: string): number {
  return (toUtc(date).getUTCDay() + 6) % 7;
}

export function daysInMonth(month: string): number {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m, 0)).getUTCDate();
}

export function shiftMonth(month: string, delta: number): string {
  const [year, m] = month.split("-").map(Number);
  const zeroBased = year * 12 + (m - 1) + delta;
  return `${pad(Math.floor(zeroBased / 12), 4)}-${pad((zeroBased % 12) + 1)}`;
}

/** Suma meses recortando al último día si el día no existe en el mes destino. */
export function addMonths(date: string, months: number): string {
  const target = shiftMonth(date.slice(0, 7), months);
  return `${target}-${pad(Math.min(Number(date.slice(8)), daysInMonth(target)))}`;
}

/** Cobro n contando desde el ancla: no encadena, para que un 31 no derive a 28. */
export function nthBillingDate(anchor: string, cycle: BillingCycle, n: number): string {
  switch (cycle) {
    case "weekly":
      return addDays(anchor, 7 * n);
    case "monthly":
      return addMonths(anchor, n);
    case "yearly":
      return addMonths(anchor, 12 * n);
  }
}

/** Cobros proyectados que caen en [start, end], ambos inclusive. */
export function billingDatesBetween(
  anchor: string,
  cycle: BillingCycle,
  start: string,
  end: string,
): string[] {
  const dates: string[] = [];
  for (let n = 0; ; n++) {
    const current = nthBillingDate(anchor, cycle, n);
    if (current > end) return dates;
    if (current >= start) dates.push(current);
  }
}

/** Primeros `count` cobros en `from` o después. */
export function nextBillingDates(
  subscription: Pick<Subscription, "next_billing_date" | "billing_cycle">,
  from: string,
  count: number,
): string[] {
  const dates: string[] = [];
  for (let n = 0; dates.length < count; n++) {
    const current = nthBillingDate(subscription.next_billing_date, subscription.billing_cycle, n);
    if (current >= from) dates.push(current);
  }
  return dates;
}

export interface UpcomingCharge {
  date: string;
  subscription: Subscription;
}

export function upcomingCharges(
  subscriptions: Subscription[],
  from: string,
  count: number,
): UpcomingCharge[] {
  return subscriptions
    .filter((s) => s.active)
    .flatMap((subscription) =>
      nextBillingDates(subscription, from, count).map((date) => ({ date, subscription })),
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.subscription.name.localeCompare(b.subscription.name),
    )
    .slice(0, count);
}
