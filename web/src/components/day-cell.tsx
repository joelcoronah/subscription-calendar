import { longDate } from "@/lib/format";
import type { Subscription } from "@/lib/types";
import { ServiceIcon } from "./service-icon";

export function DayCell({
  date,
  today,
  isSelected,
  charges,
  onSelect,
}: {
  date: string;
  today: string;
  isSelected: boolean;
  charges: Subscription[];
  onSelect: (date: string) => void;
}) {
  const day = Number(date.slice(8));
  const isToday = date === today;
  const [first] = charges;
  const summary = first ? `se cobra ${charges.map((s) => s.name).join(", ")}` : "sin cobros";

  return (
    <li>
      <button
        type="button"
        aria-pressed={isSelected}
        aria-current={isToday ? "date" : undefined}
        aria-label={`${longDate(date)}, ${summary}`}
        onClick={() => onSelect(date)}
        className={`grid h-13 w-full place-items-center rounded-control hover:bg-surface ${
          isSelected ? "bg-surface" : ""
        }`}
      >
        {first ? (
          <span className="relative">
            <ServiceIcon name={first.name} className="size-7.5 rounded-[9px] min-[360px]:size-9 min-[360px]:rounded-[10px]" />
            {charges.length > 1 && (
              <span className="absolute -top-1.5 -right-1.5 z-10 rounded-full min-[400px]:-right-2.5 bg-ink-soft px-1 text-[0.625rem] leading-4 font-semibold text-paper ring-2 ring-paper">
                +{charges.length - 1}
              </span>
            )}
            <DayBadge day={day} isToday={isToday} isCharged={date < today} />
          </span>
        ) : (
          <span
            className={`grid size-8 place-items-center rounded-full font-medium min-[360px]:size-9 tabular-nums ${
              isToday ? "bg-ink text-paper" : ""
            }`}
          >
            {day}
          </span>
        )}
      </button>
    </li>
  );
}

/** El número del día sobre el icono. La marca de visto indica que ese cobro ya pasó. */
function DayBadge({
  day,
  isToday,
  isCharged,
}: {
  day: number;
  isToday: boolean;
  isCharged: boolean;
}) {
  return (
    <span
      className={`absolute -right-1.5 -bottom-2 z-10 flex items-center justify-center gap-0.5 rounded-full text-[0.6875rem] leading-none font-semibold tabular-nums min-[400px]:-right-2.5 ${
        isToday ? "size-5.5 bg-ink text-paper" : "h-4.5 min-w-4.5 bg-paper px-1 shadow-badge"
      }`}
    >
      {isCharged && (
        <svg
          viewBox="0 0 8 8"
          className="size-2 text-ink-faint"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m1 4.5 2 2 4-5" />
        </svg>
      )}
      {day}
    </span>
  );
}
