import { formatMoney, monthShort, relativeDay } from "@/lib/format";
import { estimateSpend } from "@/lib/money";
import { daysBetween, upcomingCharges } from "@/lib/schedule";
import type { Subscription } from "@/lib/types";

const UPCOMING_COUNT = 6;

export function SpendSummary({ subscriptions }: { subscriptions: Subscription[] | null }) {
  const estimates = subscriptions && estimateSpend(subscriptions);

  return (
    <section aria-labelledby="spend-title">
      <h2 id="spend-title" className="text-xl font-bold">
        Gasto estimado
      </h2>
      {!estimates ? (
        <p className="mt-2 text-ink-soft">…</p>
      ) : estimates.length === 0 ? (
        <p className="mt-2 text-ink-soft">Añade una suscripción activa para ver la estimación.</p>
      ) : (
        <>
          <table className="mt-2 w-full">
            <thead>
              <tr className="text-left text-ink-soft">
                <th scope="col" className="font-normal">Al mes</th>
                <th scope="col" className="text-right font-normal">Al año</th>
              </tr>
            </thead>
            <tbody>
              {estimates.map((e) => (
                <tr key={e.currency} className="align-baseline">
                  <td className="type-narrow text-4xl leading-tight">
                    {formatMoney(e.monthly, e.currency)}
                  </td>
                  <td className="type-narrow text-right text-2xl leading-tight">
                    {formatMoney(e.yearly, e.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-sm text-ink-soft">
            Media de las suscripciones activas, con las anuales y semanales repartidas por mes.
          </p>
        </>
      )}
    </section>
  );
}

export function UpcomingList({
  subscriptions,
  today,
  onEdit,
}: {
  subscriptions: Subscription[] | null;
  today: string;
  onEdit: (subscription: Subscription) => void;
}) {
  const charges = subscriptions && upcomingCharges(subscriptions, today, UPCOMING_COUNT);

  return (
    <section aria-labelledby="upcoming-title">
      <h2 id="upcoming-title" className="text-xl font-bold">
        Próximos cobros
      </h2>
      {!charges ? (
        <p className="mt-2 text-ink-soft">…</p>
      ) : charges.length === 0 ? (
        <p className="mt-2 text-ink-soft">No hay ningún cobro a la vista.</p>
      ) : (
        <ol className="mt-3 flex flex-col gap-2">
          {charges.map(({ date, subscription: s }) => (
            <li key={`${s.id}-${date}`}>
              <button
                type="button"
                onClick={() => onEdit(s)}
                className="flex w-full items-center gap-3 text-left hover:bg-wall-deep"
              >
                <span className="w-12 shrink-0 bg-paper py-1 text-center">
                  <span className="type-narrow block text-2xl leading-none">
                    {Number(date.slice(8))}
                  </span>
                  <span className="block text-sm leading-tight">{monthShort(date)}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="sr-only">Editar </span>
                  <span className="block truncate font-semibold">{s.name}</span>
                  <span className="block text-sm text-ink-soft">
                    {relativeDay(daysBetween(today, date))}
                  </span>
                </span>
                <span className="pr-1 tabular-nums">{formatMoney(s.amount, s.currency)}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
