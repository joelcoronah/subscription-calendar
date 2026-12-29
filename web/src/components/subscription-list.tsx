import { CYCLE_LABEL, formatMoney, shortDate } from "@/lib/format";
import { estimateSpend } from "@/lib/money";
import { nextBillingDates } from "@/lib/schedule";
import type { Subscription } from "@/lib/types";
import { SubscriptionRow } from "./subscription-row";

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
  if (subscriptions.length === 0) return null;
  const sorted = [...subscriptions].sort(
    (a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name),
  );

  return (
    <details className="group mt-8 border-t border-line pt-2">
      <summary className="flex min-h-11 list-none items-center gap-2 rounded-control font-medium text-ink-soft hover:text-ink [&::-webkit-details-marker]:hidden">
        Todas las suscripciones ({subscriptions.length})
        <svg
          aria-hidden
          viewBox="0 0 20 20"
          className="ml-auto size-5 group-open:rotate-180"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m5 7.5 5 5 5-5" />
        </svg>
      </summary>
      <ul>
        {sorted.map((s) => (
          <li key={s.id} className={s.active ? "" : "opacity-60"}>
            <SubscriptionRow
              subscription={s}
              detail={
                s.active
                  ? `${CYCLE_LABEL[s.billing_cycle]}, ${shortDate(nextBillingDates(s, today, 1)[0])}`
                  : "En pausa"
              }
              onEdit={onEdit}
            />
          </li>
        ))}
      </ul>
      {estimateSpend(subscriptions).map((e) => (
        <p key={e.currency} className="mt-2 text-sm text-ink-soft tabular-nums">
          De media, {formatMoney(e.monthly, e.currency)} al mes y{" "}
          {formatMoney(e.yearly, e.currency)} al año.
        </p>
      ))}
    </details>
  );
}
