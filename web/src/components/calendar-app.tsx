"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { API_URL, ApiError, ApiUnreachableError, api } from "@/lib/api";
import { createDemoClient } from "@/lib/demo";
import { amountDue, mainCurrency } from "@/lib/money";
import { shiftMonth, todayIso } from "@/lib/schedule";
import type { BillingCalendar, NewSubscription, Subscription } from "@/lib/types";
import { CalendarCard } from "./calendar-card";
import { DayDetail } from "./day-detail";
import { MonthSummary } from "./month-summary";
import { SubscriptionDialog, type DialogTarget } from "./subscription-dialog";
import { SubscriptionList } from "./subscription-list";
import { UpcomingList } from "./upcoming-list";

type Source = "api" | "demo";

interface Data {
  subscriptions: Subscription[];
  calendar: BillingCalendar;
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : "Algo ha fallado. Inténtalo de nuevo.";

/** El calendario solo trae el id: se cruza con la lista para la categoría y para editar. */
function groupByDate({ subscriptions, calendar }: Data): Map<string, Subscription[]> {
  const byId = new Map(subscriptions.map((s) => [s.id, s]));
  return new Map(
    calendar.days.map(({ date, charges }) => [
      date,
      charges.flatMap((charge) => byId.get(charge.subscription_id) ?? []),
    ]),
  );
}

function subscribeToDayChange(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

export function CalendarApp() {
  // La fecha de hoy depende del navegador; en el HTML prerenderizado aún no se conoce.
  const today = useSyncExternalStore(subscribeToDayChange, () => todayIso(), () => null);
  return today ? <Workspace today={today} /> : <Loading />;
}

/** Una sola columna, pensada para el móvil y centrada en pantallas grandes. */
function Screen({ action, children }: { action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[26.25rem] px-4 pb-16">
      <header className="relative flex h-16 items-center justify-center">
        <h1 className="text-[1.0625rem] font-semibold">Suscripciones</h1>
        {action}
      </header>
      {children}
    </div>
  );
}

function Loading() {
  return (
    <Screen>
      <p className="grid min-h-[60vh] place-items-center text-ink-soft">Cargando el calendario…</p>
    </Screen>
  );
}

function Workspace({ today }: { today: string }) {
  const [demoClient] = useState(() => createDemoClient(today));
  const [source, setSource] = useState<Source>("api");
  const [offline, setOffline] = useState(false);
  const [checking, setChecking] = useState(false);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogTarget | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const hasConnected = useRef(false);

  const client = source === "demo" ? demoClient : api;
  const reload = useCallback(() => setRevision((r) => r + 1), []);

  useEffect(() => {
    let stale = false;
    Promise.all([client.list(), client.calendar(month)]).then(
      ([subscriptions, calendar]) => {
        if (stale) return;
        if (source === "api") hasConnected.current = true;
        setData({ subscriptions, calendar });
        setError(null);
      },
      (reason: unknown) => {
        if (stale) return;
        // El demo solo entra solo si nunca hubo conexión: si la API cae a mitad de uso,
        // cambiar a datos de ejemplo haría creer que los cambios se están guardando.
        if (reason instanceof ApiUnreachableError && !hasConnected.current) {
          setOffline(true);
          setSource("demo");
        } else {
          setError(messageOf(reason));
        }
      },
    );
    return () => {
      stale = true;
    };
  }, [client, source, month, revision]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  function goToMonth(target: string) {
    setMonth(target);
    setSelected(null);
  }

  function showDemo() {
    setData(null);
    setError(null);
    setOffline(false);
    setSource("demo");
  }

  async function connect() {
    setChecking(true);
    try {
      await api.list();
    } catch (reason) {
      if (reason instanceof ApiUnreachableError) {
        setOffline(true);
        setNotice(`Sigue sin haber respuesta de ${API_URL}`);
        return;
      }
      // Hay servidor pero falla: se cambia a él y la carga mostrará el error concreto.
    } finally {
      setChecking(false);
    }
    setData(null);
    setSource("api");
  }

  /** Un 404 significa que la lista está desfasada: se refresca además de avisar. */
  async function reloadIfMissing<T>(operation: Promise<T>): Promise<T> {
    try {
      return await operation;
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 404) reload();
      throw reason;
    }
  }

  async function save(values: NewSubscription, existing: Subscription | null) {
    if (existing) {
      const patch = Object.fromEntries(
        Object.entries(values).filter(
          ([key, value]) => existing[key as keyof NewSubscription] !== value,
        ),
      );
      if (Object.keys(patch).length > 0) {
        await reloadIfMissing(client.update(existing.id, patch));
      }
      setNotice("Cambios guardados");
    } else {
      await client.create(values);
      setNotice(`${values.name} añadida`);
    }
    setDialog(null);
    reload();
  }

  async function remove(subscription: Subscription) {
    await reloadIfMissing(client.remove(subscription.id));
    setNotice(`${subscription.name} eliminada`);
    setDialog(null);
    reload();
  }

  const subscriptions = data?.subscriptions ?? null;
  // Mientras llega otro mes no se pintan los cobros del anterior bajo el título nuevo.
  const current = data?.calendar.month === month ? data : null;
  const chargesByDate = current && groupByDate(current);
  const loading = !current && !error;
  const edit = (subscription: Subscription) => setDialog({ kind: "edit", subscription });
  const add = (date: string) => setDialog({ kind: "create", date });

  return (
    <Screen
      action={
        <button
          type="button"
          aria-label="Añadir suscripción"
          className="btn-icon absolute -right-2 disabled:opacity-50"
          disabled={!data}
          onClick={() => add(selected ?? today)}
        >
          <svg
            aria-hidden
            viewBox="0 0 20 20"
            className="size-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M10 4v12M4 10h12" />
          </svg>
        </button>
      }
    >
      <main>
        {source === "demo" && (
          <Banner action={checking ? "Conectando…" : "Conectar"} busy={checking} onAction={connect}>
            <strong className="font-semibold text-ink">Son datos de ejemplo.</strong>{" "}
            {offline && <>El servidor no responde. </>}
            Los cambios no se guardan.
          </Banner>
        )}
        {error && (
          <Banner role="alert" action="Reintentar" onAction={reload}>
            <strong className="font-semibold text-danger">No se pudieron cargar los datos.</strong>{" "}
            {error}
          </Banner>
        )}

        <MonthSummary
          month={month}
          today={today}
          amounts={current && amountDue(current.calendar, today)}
          currency={mainCurrency(subscriptions ?? [])}
          loading={loading}
        />
        <CalendarCard
          month={month}
          today={today}
          chargesByDate={chargesByDate}
          loading={loading}
          selected={selected}
          onSelect={(date) => setSelected(date === selected ? null : date)}
          onPrevious={() => goToMonth(shiftMonth(month, -1))}
          onNext={() => goToMonth(shiftMonth(month, 1))}
          onToday={() => goToMonth(today.slice(0, 7))}
        />
        {selected && chargesByDate && (
          <DayDetail
            date={selected}
            charges={chargesByDate.get(selected) ?? []}
            onEdit={edit}
            onAdd={() => add(selected)}
          />
        )}
        <UpcomingList
          subscriptions={subscriptions}
          today={today}
          onEdit={edit}
          onAdd={() => add(today)}
        />
        {subscriptions && (
          <SubscriptionList subscriptions={subscriptions} today={today} onEdit={edit} />
        )}
        {source === "api" && (
          <button
            type="button"
            className="mt-6 min-h-11 text-sm text-ink-soft underline underline-offset-4 hover:text-ink"
            onClick={showDemo}
          >
            Ver datos de ejemplo
          </button>
        )}
      </main>

      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-6 z-20 flex justify-center px-4"
      >
        {notice && (
          <p className="rounded-control bg-ink px-4 py-3 text-sm font-medium text-paper">{notice}</p>
        )}
      </div>

      {dialog && (
        <SubscriptionDialog
          target={dialog}
          categories={[
            ...new Set((subscriptions ?? []).flatMap((s) => (s.category ? [s.category] : []))),
          ].sort()}
          onClose={() => setDialog(null)}
          onSave={save}
          onDelete={remove}
        />
      )}
    </Screen>
  );
}

function Banner({
  role,
  action,
  busy = false,
  onAction,
  children,
}: {
  role?: "alert";
  action: string;
  busy?: boolean;
  onAction: () => void;
  children: ReactNode;
}) {
  return (
    <div
      role={role}
      className="mb-2 flex items-center gap-3 rounded-panel bg-surface py-1.5 pr-1.5 pl-4 text-[0.8125rem] leading-snug text-ink-soft"
    >
      <p className="min-w-0 flex-1 py-1.5 break-words">{children}</p>
      <button
        type="button"
        disabled={busy}
        onClick={onAction}
        className="min-h-11 shrink-0 rounded-control px-3 font-semibold text-ink hover:bg-ink/4 disabled:opacity-50"
      >
        {action}
      </button>
    </div>
  );
}
