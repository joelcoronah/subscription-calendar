import { formatMoney, longDate, monthName } from "@/lib/format";
import { daysInMonth, weekdayIndex } from "@/lib/schedule";
import type { Subscription } from "@/lib/types";
import { categoryTint } from "./category";

const WEEKDAYS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const MAX_CHIPS = 2;

interface MonthSheetProps {
  month: string;
  today: string;
  /** null mientras no hay datos de este mes. */
  chargesByDate: Map<string, Subscription[]> | null;
  totals: Record<string, string>;
  loading: boolean;
  direction: "next" | "prev" | null;
  selected: string | null;
  onSelect: (date: string) => void;
  onEdit: (subscription: Subscription) => void;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
}

export function MonthSheet({
  month,
  today,
  chargesByDate,
  totals: totalsByCurrency,
  loading,
  direction,
  selected,
  onSelect,
  onEdit,
  onPrevious,
  onNext,
  onToday,
}: MonthSheetProps) {
  const leading = weekdayIndex(`${month}-01`);
  const count = daysInMonth(month);
  const trailing = (7 - ((leading + count) % 7)) % 7;
  const totals = Object.entries(totalsByCurrency);
  const turn =
    direction === "next" ? "animate-turn-next" : direction === "prev" ? "animate-turn-prev" : "";

  return (
    <section aria-labelledby="month-title" aria-busy={loading} className="bg-paper">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 p-4 sm:p-6">
        <div>
          <h2
            id="month-title"
            aria-live="polite"
            className="type-wide text-[clamp(2.25rem,6vw,4.25rem)] leading-none"
          >
            {monthName(month)}
          </h2>
          <div className="mt-3 flex items-center gap-2">
            <span className="type-narrow mr-2 text-2xl leading-none">{month.slice(0, 4)}</span>
            <MonthButton label="Mes anterior" onClick={onPrevious} path="M12.5 4 6.5 10l6 6" />
            <MonthButton label="Mes siguiente" onClick={onNext} path="m7.5 4 6 6-6 6" />
            {month !== today.slice(0, 7) && (
              <button type="button" className="btn btn-line" onClick={onToday}>
                Volver a hoy
              </button>
            )}
          </div>
        </div>

        <div className="sm:text-right">
          <p className="text-ink-soft">Total del mes</p>
          {loading ? (
            <p className="type-narrow text-3xl leading-tight">…</p>
          ) : totals.length > 0 ? (
            totals.map(([currency, amount]) => (
              <p key={currency} className="type-narrow text-3xl leading-tight">
                {formatMoney(amount, currency)}
              </p>
            ))
          ) : (
            <p className="text-lg font-semibold">{chargesByDate ? "Sin cobros previstos" : "—"}</p>
          )}
        </div>
      </div>

      <div aria-hidden className="grid grid-cols-7 border-b-2 border-ink text-sm font-semibold">
        {WEEKDAYS.map((day, i) => (
          <span key={day} className={`px-1.5 pb-2 sm:px-2 ${i === 6 ? "text-sunday" : ""}`}>
            <span className="sm:hidden">{day.slice(0, 2)}</span>
            <span className="hidden sm:inline">{day}</span>
          </span>
        ))}
      </div>

      <div className="overflow-hidden">
        <ol key={month} className={`grid grid-cols-7 gap-px bg-line ${turn}`}>
          {Array.from({ length: leading }, (_, i) => (
            <li key={`before-${i}`} aria-hidden className="bg-[#f8f5fa]" />
          ))}
          {Array.from({ length: count }, (_, i) => {
            const date = `${month}-${String(i + 1).padStart(2, "0")}`;
            return (
              <DayCell
                key={date}
                date={date}
                isToday={date === today}
                isSelected={date === selected}
                charges={chargesByDate?.get(date) ?? []}
                onSelect={onSelect}
                onEdit={onEdit}
              />
            );
          })}
          {Array.from({ length: trailing }, (_, i) => (
            <li key={`after-${i}`} aria-hidden className="bg-[#f8f5fa]" />
          ))}
        </ol>
      </div>
    </section>
  );
}

function MonthButton({
  label,
  path,
  onClick,
}: {
  label: string;
  path: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="btn btn-line w-11 !px-0"
    >
      <svg aria-hidden viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d={path} />
      </svg>
    </button>
  );
}

function DayCell({
  date,
  isToday,
  isSelected,
  charges,
  onSelect,
  onEdit,
}: {
  date: string;
  isToday: boolean;
  isSelected: boolean;
  charges: Subscription[];
  onSelect: (date: string) => void;
  onEdit: (subscription: Subscription) => void;
}) {
  const summary =
    charges.length === 0
      ? "sin cobros"
      : `${charges.length} ${charges.length === 1 ? "cobro" : "cobros"}`;
  const numberColor = isToday
    ? "bg-ink text-white"
    : weekdayIndex(date) === 6
      ? "text-sunday"
      : "";
  const hidden = charges.length - MAX_CHIPS;

  return (
    <li
      className={`relative flex min-h-16 min-w-0 flex-col gap-1 bg-paper p-1 sm:min-h-34 sm:p-1.5 ${
        isSelected ? "outline-2 -outline-offset-2 outline-ink" : ""
      }`}
    >
      {/* Botón a celda completa; los cobros quedan por encima con su propio botón. */}
      <button
        type="button"
        aria-pressed={isSelected}
        aria-current={isToday ? "date" : undefined}
        aria-label={`${longDate(date)}, ${summary}`}
        onClick={() => onSelect(date)}
        className="absolute inset-0 hover:bg-ink/5 focus-visible:-outline-offset-3"
      />
      <span
        aria-hidden
        className={`type-narrow pointer-events-none relative self-start px-1 text-2xl leading-7 ${numberColor}`}
      >
        {Number(date.slice(8))}
      </span>

      <span aria-hidden className="pointer-events-none relative flex flex-wrap gap-1 px-1 sm:hidden">
        {charges.slice(0, 4).map((s) => (
          <span key={s.id} className={`size-2.5 ring-1 ring-ink/40 ${categoryTint(s.category)}`} />
        ))}
      </span>

      {charges.slice(0, MAX_CHIPS).map((s) => (
        <button
          key={s.id}
          type="button"
          title={s.name}
          onClick={() => onEdit(s)}
          className={`relative hidden rounded-[3px] px-1.5 py-1 text-left text-[0.8125rem] leading-tight hover:brightness-95 sm:block ${categoryTint(s.category)}`}
        >
          <span className="sr-only">Editar </span>
          <span className="block truncate font-semibold">{s.name}</span>
          <span className="block truncate tabular-nums">{formatMoney(s.amount, s.currency)}</span>
        </button>
      ))}
      {hidden > 0 && (
        <span
          aria-hidden
          className="pointer-events-none relative hidden px-1.5 text-[0.8125rem] font-semibold sm:block"
        >
          y {hidden} más
        </span>
      )}
    </li>
  );
}
