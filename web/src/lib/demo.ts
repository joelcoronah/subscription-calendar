import { ApiError } from "./api";
import { sumByCurrency } from "./money";
import { billingDatesBetween, daysInMonth } from "./schedule";
import type { CalendarDay, NewSubscription, Subscription, SubscriptionsClient } from "./types";

type Seed = Pick<NewSubscription, "name" | "amount"> & Partial<NewSubscription> & { day: number };

const SEEDS: Seed[] = [
  { name: "Netflix", amount: "13.99", day: 5, category: "streaming" },
  { name: "Spotify Familiar", amount: "20.99", day: 5, category: "música" },
  { name: "iCloud+ 200 GB", amount: "2.99", day: 5, category: "nube", source: "gmail" },
  { name: "Gimnasio", amount: "34.90", day: 1, category: "salud", reminder_days_before: 5 },
  { name: "Cesta de verdura", amount: "18.50", day: 3, category: "hogar", billing_cycle: "weekly" },
  { name: "GitHub Pro", amount: "4.00", day: 18, currency: "USD", category: "software" },
  { name: "Figma", amount: "16.00", day: 27, currency: "USD", category: "software" },
  { name: "Seguro del hogar", amount: "186.00", day: 22, category: "hogar", billing_cycle: "yearly" },
  { name: "Filmin (prueba)", amount: "0.00", day: 28, category: "streaming", source: "gmail" },
  { name: "Fibra y móvil", amount: "42.00", day: 31, category: "hogar" },
  { name: "Revista digital", amount: "6.50", day: 12, category: "lectura", active: false },
];

/** Implementa la API en memoria. Los cambios se pierden al recargar la página. */
export function createDemoClient(today: string): SubscriptionsClient {
  const month = today.slice(0, 7);
  let nextId = 1;
  const newId = () => `demo-${nextId++}`;

  let subscriptions: Subscription[] = SEEDS.map(({ day, ...seed }) => ({
    id: newId(),
    currency: "EUR",
    billing_cycle: "monthly",
    next_billing_date: `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, "0")}`,
    reminder_days_before: 3,
    category: null,
    source: "manual",
    active: true,
    ...seed,
  }));

  function assertExists(id: string) {
    if (!subscriptions.some((s) => s.id === id)) {
      throw new ApiError("Esta suscripción ya no existe.", 404);
    }
  }

  return {
    async list({ active } = {}) {
      return subscriptions
        .filter((s) => active === undefined || s.active === active)
        .sort(
          (a, b) =>
            a.next_billing_date.localeCompare(b.next_billing_date) || a.name.localeCompare(b.name),
        );
    },

    async create(data) {
      const created = { ...data, id: newId() };
      subscriptions = [...subscriptions, created];
      return created;
    },

    async update(id, patch) {
      assertExists(id);
      subscriptions = subscriptions.map((s) => (s.id === id ? { ...s, ...patch } : s));
      return subscriptions.find((s) => s.id === id)!;
    },

    async remove(id) {
      assertExists(id);
      subscriptions = subscriptions.filter((s) => s.id !== id);
    },

    async calendar(requested) {
      const start = `${requested}-01`;
      const end = `${requested}-${daysInMonth(requested)}`;
      const byDate = new Map<string, Subscription[]>();
      for (const s of subscriptions) {
        if (!s.active) continue;
        for (const date of billingDatesBetween(s.next_billing_date, s.billing_cycle, start, end)) {
          byDate.set(date, [...(byDate.get(date) ?? []), s]);
        }
      }
      const days: CalendarDay[] = [...byDate]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, charged]) => ({
          date,
          charges: charged
            .sort((a, b) => a.name.localeCompare(b.name))
            .map(({ id, name, amount, currency }) => ({
              subscription_id: id,
              name,
              amount,
              currency,
            })),
        }));
      return {
        month: requested,
        days,
        totals: sumByCurrency(days.flatMap((d) => d.charges)),
      };
    },
  };
}
