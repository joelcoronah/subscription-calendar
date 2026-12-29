import { monthName } from "@/lib/format";
import { addDays, daysInMonth, weekdayIndex } from "@/lib/schedule";
import type { Subscription } from "@/lib/types";
import { DayCell } from "./day-cell";

const WEEKDAYS = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];
const RINGS = 11;

export function CalendarCard({
  month,
  today,
  chargesByDate,
  loading,
  selected,
  onSelect,
  onPrevious,
  onNext,
  onToday,
}: {
  month: string;
  today: string;
  /** null mientras no hay datos de este mes. */
  chargesByDate: Map<string, Subscription[]> | null;
  loading: boolean;
  selected: string | null;
  onSelect: (date: string) => void;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
}) {
  const first = `${month}-01`;
  const leading = weekdayIndex(first);
  const weeks = Math.ceil((leading + daysInMonth(month)) / 7);
  const dates = Array.from({ length: weeks * 7 }, (_, i) => addDays(first, i - leading));

  return (
    <section
      aria-labelledby="month-title"
      aria-busy={loading}
      className="relative isolate rounded-card bg-paper px-3 pt-6 pb-3 shadow-card"
    >
      <SpiralBinding />

      <div className="flex items-center pl-3">
        <h2
          id="month-title"
          aria-live="polite"
          className="mr-auto text-xl font-semibold tracking-tight"
        >
          {monthName(month)}{" "}
          <span className="font-normal text-ink-faint">{month.slice(0, 4)}</span>
        </h2>
        {month !== today.slice(0, 7) && (
          <button
            type="button"
            onClick={onToday}
            className="min-h-11 rounded-control px-3 text-sm font-medium text-ink-soft hover:bg-surface hover:text-ink"
          >
            Hoy
          </button>
        )}
        <MonthButton label="Mes anterior" onClick={onPrevious} path="M12 4.5 6.5 10l5.5 5.5" />
        <MonthButton label="Mes siguiente" onClick={onNext} path="m8 4.5 5.5 5.5L8 15.5" />
      </div>

      <div aria-hidden className="mt-2 grid grid-cols-7 text-center text-[0.8125rem] text-ink-faint">
        {WEEKDAYS.map((day) => (
          <span key={day} className="py-1.5">
            {day}
          </span>
        ))}
      </div>

      <ol className="grid grid-cols-7">
        {dates.map((date) =>
          date.startsWith(month) ? (
            <DayCell
              key={date}
              date={date}
              today={today}
              isSelected={date === selected}
              charges={chargesByDate?.get(date) ?? []}
              onSelect={onSelect}
            />
          ) : (
            <li
              key={date}
              aria-hidden
              className="grid h-13 place-items-center font-medium text-ink-faint/50 tabular-nums"
            >
              {Number(date.slice(8))}
            </li>
          ),
        )}
      </ol>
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
    <button type="button" aria-label={label} onClick={onClick} className="btn-icon">
      <svg
        aria-hidden
        viewBox="0 0 20 20"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={path} />
      </svg>
    </button>
  );
}

/** Espiral de libreta: cada anilla es un alambre plano que entra en su agujero de la hoja. */
function SpiralBinding() {
  return (
    <div aria-hidden className="absolute inset-x-10 -top-2.5 flex justify-between">
      {Array.from({ length: RINGS }, (_, i) => (
        <span
          key={i}
          className="relative h-6 w-1.5 rounded-full bg-wire shadow-[inset_-2px_0_0_var(--color-wire-shade)] before:absolute before:-bottom-0.5 before:-left-0.5 before:-z-10 before:size-2.5 before:rounded-full before:bg-line"
        />
      ))}
    </div>
  );
}
