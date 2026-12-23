import { CYCLE_LABEL, formatMoney, shortDate } from "@/lib/format";
import { nextBillingDates } from "@/lib/schedule";
import type { Subscription } from "@/lib/types";
import { categoryTint } from "./category";

/** Todas, también las pausadas: el calendario no las muestra y hay que poder editarlas. */
export function SubscriptionList({
  subscriptions,
  today,
  onEdit,
}: {
  subscriptions: Subscription[];
  today: string;
  onEdit: (subscription: Subscription) => void;
}) {
  const sorted = [...subscriptions].sort(
    (a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name),
  );

  return (
    <section aria-labelledby="all-title" className="lg:col-span-2">
      <h2 id="all-title" className="text-xl font-bold">
        Todas las suscripciones
      </h2>
      {sorted.length === 0 ? (
        <p className="mt-2 text-ink-soft">
          Aún no hay ninguna. Usa «Añadir suscripción» y aparecerá en el calendario.
        </p>
      ) : (
        <ul className="mt-3 grid gap-x-10 sm:grid-cols-2 xl:grid-cols-3">
          {sorted.map((s) => (
            <li key={s.id} className="border-t border-ink/25">
              <button
                type="button"
                onClick={() => onEdit(s)}
                className="flex w-full items-center gap-3 py-3 text-left hover:bg-wall-deep"
              >
                <span
                  aria-hidden
                  className={`size-5 shrink-0 ring-1 ring-ink/40 ${categoryTint(s.category)}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="sr-only">Editar </span>
                  <span className="block truncate font-semibold">{s.name}</span>
                  <span className="block truncate text-sm text-ink-soft">
                    {s.active
                      ? `Próximo cobro: ${shortDate(nextBillingDates(s, today, 1)[0])}`
                      : "En pausa"}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block tabular-nums">{formatMoney(s.amount, s.currency)}</span>
                  <span className="block text-sm text-ink-soft">
                    {CYCLE_LABEL[s.billing_cycle]}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
