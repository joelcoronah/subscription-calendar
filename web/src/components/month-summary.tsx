import { formatMoney, monthName } from "@/lib/format";

export function MonthSummary({
  month,
  today,
  amounts,
  currency,
  loading,
}: {
  month: string;
  today: string;
  /** Moneda → importe; null mientras no hay datos de este mes. */
  amounts: Record<string, string> | null;
  /** La que va en grande si hay varias: nunca se suman entre sí. */
  currency: string;
  loading: boolean;
}) {
  const main = !amounts || amounts[currency] ? currency : (Object.keys(amounts)[0] ?? currency);
  const others = Object.entries(amounts ?? {}).filter(([code]) => code !== main);
  const figure = amounts ? formatMoney(amounts[main] ?? "0", main) : loading ? "…" : "—";

  return (
    <section aria-label="Resumen del mes" aria-busy={loading} className="pt-8 pb-14 text-center">
      <p
        className={`leading-none font-bold tracking-[-0.045em] tabular-nums ${
          figure.length > 10 ? "text-[clamp(1.75rem,10vw,2.5rem)]" : "text-[clamp(2.5rem,14vw,3.5rem)]"
        } ${amounts ? "" : "text-ink-faint"}`}
      >
        {figure}
      </p>
      {others.map(([code, amount]) => (
        <p key={code} className="mt-2 text-xl font-semibold tracking-tight tabular-nums">
          + {formatMoney(amount, code)}
        </p>
      ))}
      <p className="mt-3 text-ink-soft">
        {month === today.slice(0, 7)
          ? "Por pagar este mes"
          : `Total de ${monthName(month).toLowerCase()}`}
      </p>
    </section>
  );
}
