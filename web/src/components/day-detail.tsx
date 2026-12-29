import { CYCLE_LABEL, longDate } from "@/lib/format";
import type { Subscription } from "@/lib/types";
import { SubscriptionRow } from "./subscription-row";

export function DayDetail({
  date,
  charges,
  onEdit,
  onAdd,
}: {
  date: string;
  charges: Subscription[];
  onEdit: (subscription: Subscription) => void;
  onAdd: () => void;
}) {
  return (
    <section
      aria-labelledby="day-title"
      className="mt-8 rounded-panel bg-surface py-2 pr-2 pl-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="day-title" className="font-semibold">
          {longDate(date)}
        </h2>
        <button
          type="button"
          onClick={onAdd}
          className="min-h-11 rounded-control px-3 text-sm font-medium text-ink-soft hover:bg-ink/4 hover:text-ink"
        >
          Añadir
          <span className="sr-only"> suscripción en este día</span>
        </button>
      </div>
      {charges.length === 0 ? (
        <p className="pb-2 text-sm text-ink-soft">No se cobra nada este día.</p>
      ) : (
        <ul className="pr-2">
          {charges.map((s) => (
            <li key={s.id}>
              <SubscriptionRow
                subscription={s}
                detail={[CYCLE_LABEL[s.billing_cycle], s.category].filter(Boolean).join(", ")}
                onEdit={onEdit}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
