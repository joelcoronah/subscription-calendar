/**
 * Los importes llegan como string decimal. Se suman como enteros (diezmilésimas) y solo
 * se convierten a número con decimales al mostrarlos. Nunca se mezclan monedas.
 */
import type { BillingCalendar, BillingCycle, Subscription } from "./types";

const SCALE = 10_000;

const CHARGES_PER_YEAR: Record<BillingCycle, number> = { weekly: 52, monthly: 12, yearly: 1 };

export function toUnits(amount: string): number {
  return Math.round(Number(amount) * SCALE);
}

export function toDecimalString(units: number): string {
  const [integer, fraction] = (units / SCALE).toFixed(4).split(".");
  return `${integer}.${fraction.replace(/0{1,2}$/, "")}`;
}

export function sumByCurrency(
  items: Pick<Subscription, "amount" | "currency">[],
): Record<string, string> {
  const units = new Map<string, number>();
  for (const { amount, currency } of items) {
    units.set(currency, (units.get(currency) ?? 0) + toUnits(amount));
  }
  return Object.fromEntries(
    [...units].sort(([a], [b]) => a.localeCompare(b)).map(([c, u]) => [c, toDecimalString(u)]),
  );
}

/**
 * Lo que queda por cobrar en el mes en curso, con los cobros de hoy incluidos.
 * En cualquier otro mes, su total.
 */
export function amountDue(calendar: BillingCalendar, today: string): Record<string, string> {
  if (calendar.month !== today.slice(0, 7)) return calendar.totals;
  return sumByCurrency(calendar.days.filter((d) => d.date >= today).flatMap((d) => d.charges));
}

/** La moneda con más suscripciones activas: la que se muestra en grande. */
export function mainCurrency(subscriptions: Pick<Subscription, "active" | "currency">[]): string {
  const counts = new Map<string, number>();
  for (const { active, currency } of subscriptions) {
    if (active) counts.set(currency, (counts.get(currency) ?? 0) + 1);
  }
  const ranked = [...counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
  return ranked[0]?.[0] ?? "EUR";
}

export interface SpendEstimate {
  currency: string;
  monthly: string;
  yearly: string;
}

/** Gasto medio de las suscripciones activas: 52 semanas, 12 meses o 1 cobro al año. */
export function estimateSpend(subscriptions: Subscription[]): SpendEstimate[] {
  const yearly = new Map<string, number>();
  for (const s of subscriptions) {
    if (!s.active) continue;
    const units = toUnits(s.amount) * CHARGES_PER_YEAR[s.billing_cycle];
    yearly.set(s.currency, (yearly.get(s.currency) ?? 0) + units);
  }
  return [...yearly]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, units]) => ({
      currency,
      monthly: toDecimalString(Math.round(units / 12)),
      yearly: toDecimalString(units),
    }));
}

/** Acepta "9,99" o "9.99" y devuelve el string decimal de la API, o null si no es válido. */
export function parseAmountInput(input: string): string | null {
  const normalized = input.trim().replace(",", ".");
  return /^\d{1,9}(\.\d{1,4})?$/.test(normalized) ? normalized : null;
}
