import type { BillingCycle } from "./types";

const LOCALE = "es-ES";

export const CYCLE_LABEL: Record<BillingCycle, string> = {
  weekly: "Semanal",
  monthly: "Mensual",
  yearly: "Anual",
};

export function formatMoney(amount: string, currency: string): string {
  return new Intl.NumberFormat(LOCALE, { style: "currency", currency }).format(Number(amount));
}

function formatDate(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const monthName = (month: string) =>
  capitalize(formatDate(`${month}-01`, { month: "long" }));

export const monthShort = (date: string) => formatDate(date, { month: "short" });

/** "Jueves, 24 de diciembre" */
export const longDate = (date: string) =>
  capitalize(formatDate(date, { weekday: "long", day: "numeric", month: "long" }));

/** "24 dic 2026" */
export const shortDate = (date: string) =>
  formatDate(date, { day: "numeric", month: "short", year: "numeric" });

export function relativeDay(days: number): string {
  return capitalize(new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" }).format(days, "day"));
}
