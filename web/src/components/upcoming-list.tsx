import { dueDate } from "@/lib/format";
import { daysBetween, upcomingCharges } from "@/lib/schedule";
import type { Subscription } from "@/lib/types";
import { SubscriptionRow } from "./subscription-row";

const UPCOMING_COUNT = 6;

export function UpcomingList({
  subscriptions,
  today,
  onEdit,
  onAdd,
}: {
  /** null mientras no han llegado. */
  subscriptions: Subscription[] | null;
  today: string;
  onEdit: (subscription: Subscription) => void;
  onAdd: () => void;
}) {
  const charges = subscriptions && upcomingCharges(subscriptions, today, UPCOMING_COUNT);

  return (
    <section aria-labelledby="upcoming-title" className="mt-12">
      <h2 id="upcoming-title" className="text-xl font-semibold tracking-tight">
        Próximos cobros
      </h2>
      {!charges ? (
        <p className="mt-3 text-ink-faint">…</p>
      ) : subscriptions.length === 0 ? (
        <>
          <p className="mt-2 text-ink-soft">
            Añade tu primera suscripción y aparecerá en el calendario.
          </p>
          <button type="button" className="btn btn-solid mt-4" onClick={onAdd}>
            Añadir suscripción
          </button>
        </>
      ) : charges.length === 0 ? (
        <p className="mt-2 text-ink-soft">Todas tus suscripciones están en pausa.</p>
      ) : (
        <ol className="mt-2">
          {charges.map(({ date, subscription }) => (
            <li key={`${subscription.id}-${date}`}>
              <SubscriptionRow
                subscription={subscription}
                detail={dueDate(date, daysBetween(today, date))}
                onEdit={onEdit}
              />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
