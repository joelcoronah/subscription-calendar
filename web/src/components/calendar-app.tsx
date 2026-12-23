"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { API_URL, ApiError, ApiUnreachableError, api } from "@/lib/api";
import { createDemoClient } from "@/lib/demo";
import { shiftMonth, todayIso } from "@/lib/schedule";
import type { BillingCalendar, NewSubscription, Subscription } from "@/lib/types";
import { DayDetail } from "./day-detail";
import { MonthSheet } from "./month-sheet";
import { SpendSummary, UpcomingList } from "./side-panel";
import { SubscriptionDialog, type DialogTarget } from "./subscription-dialog";
import { SubscriptionList } from "./subscription-list";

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

function Loading() {
  return (
    <div className="mx-auto max-w-[88rem] p-4 sm:p-6 lg:p-8">
      <h1 className="text-lg font-bold">Calendario de suscripciones</h1>
      <p className="mt-8 grid min-h-[60vh] place-items-center bg-paper text-ink-soft">
        Cargando el calendario…
      </p>
    </div>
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
  const [direction, setDirection] = useState<"next" | "prev" | null>(null);
  const [selected, setSelected] = useState<string | null>(today);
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
    if (target === month) return;
    setDirection(target > month ? "next" : "prev");
    setMonth(target);
    setSelected(target === today.slice(0, 7) ? today : null);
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
  const edit = (subscription: Subscription) => setDialog({ kind: "edit", subscription });

  return (
    <div className="mx-auto max-w-[88rem] p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="text-lg font-bold">Calendario de suscripciones</h1>
        <div className="flex flex-wrap items-center gap-2">
          {source === "api" && (
            <button type="button" className="btn btn-line" onClick={showDemo}>
              Ver datos de ejemplo
            </button>
          )}
          <button
            type="button"
            className="btn btn-solid"
            disabled={!data}
            onClick={() => setDialog({ kind: "create", date: selected ?? today })}
          >
            Añadir suscripción
          </button>
        </div>
      </header>

      {source === "demo" && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 bg-tint-butter px-4 py-3">
          <p className="max-w-[70ch]">
            <strong>Estás viendo datos de ejemplo.</strong>{" "}
            {offline && <>El servidor {API_URL} no responde. </>}
            Puedes probarlo todo; los cambios se pierden al recargar la página.
          </p>
          <button type="button" className="btn btn-line" disabled={checking} onClick={connect}>
            {checking ? "Conectando…" : "Conectar con el servidor"}
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 bg-paper px-4 py-3"
        >
          <p className="max-w-[70ch]">
            <strong className="text-sunday">No se pudieron cargar los datos.</strong> {error}
          </p>
          <button type="button" className="btn btn-line" onClick={reload}>
            Reintentar
          </button>
        </div>
      )}

      <main className="mt-6 grid gap-x-10 gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <MonthSheet
            month={month}
            today={today}
            chargesByDate={chargesByDate}
            totals={current?.calendar.totals ?? {}}
            loading={!current && !error}
            direction={direction}
            selected={selected}
            onSelect={setSelected}
            onEdit={edit}
            onPrevious={() => goToMonth(shiftMonth(month, -1))}
            onNext={() => goToMonth(shiftMonth(month, 1))}
            onToday={() => goToMonth(today.slice(0, 7))}
          />
          {selected && chargesByDate && (
            <DayDetail
              date={selected}
              charges={chargesByDate.get(selected) ?? []}
              onEdit={edit}
              onAdd={() => setDialog({ kind: "create", date: selected })}
            />
          )}
        </div>

        <aside className="flex flex-col gap-10" aria-label="Resumen">
          <SpendSummary subscriptions={subscriptions} />
          <UpcomingList subscriptions={subscriptions} today={today} onEdit={edit} />
        </aside>

        {subscriptions && (
          <SubscriptionList subscriptions={subscriptions} today={today} onEdit={edit} />
        )}
      </main>

      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-6 z-20 flex justify-center px-4"
      >
        {notice && <p className="rounded-md bg-ink px-4 py-3 font-semibold text-white">{notice}</p>}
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
    </div>
  );
}
