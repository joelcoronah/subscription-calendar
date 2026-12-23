import { formatMoney, longDate } from "@/lib/format";
import { sumByCurrency } from "@/lib/money";
import type { Subscription } from "@/lib/types";
import { categoryTint } from "./category";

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
  const totals = Object.entries(sumByCurrency(charges));

  return (
    <section aria-labelledby="day-title" className="mt-1 bg-paper p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h3 id="day-title" className="text-xl font-bold">
          {longDate(date)}
        </h3>
        <button type="button" className="btn btn-line" onClick={onAdd}>
          Añadir en este día
        </button>
      </div>
      {charges.length === 0 ? (
        <p className="mt-2 text-ink-soft">No se cobra nada este día.</p>
      ) : (
        <>
          <ul className="mt-3">
            {charges.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => onEdit(s)}
                  className="flex min-h-11 w-full items-center gap-3 border-t border-line py-2 text-left hover:bg-ink/5"
                >
                  <span aria-hidden className={`size-4 shrink-0 ${categoryTint(s.category)}`} />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="sr-only">Editar </span>
                    <span className="font-semibold">{s.name}</span>
                    {s.category && <span className="text-ink-soft"> {s.category}</span>}
                  </span>
                  <span className="tabular-nums">{formatMoney(s.amount, s.currency)}</span>
                </button>
              </li>
            ))}
          </ul>
          {charges.length > 1 && (
            <p className="flex justify-between gap-4 border-t-2 border-ink pt-2 font-bold">
              Total del día
              <span className="text-right tabular-nums">
                {totals.map(([currency, amount]) => (
                  <span key={currency} className="block">
                    {formatMoney(amount, currency)}
                  </span>
                ))}
              </span>
            </p>
          )}
        </>
      )}
    </section>
  );
}
