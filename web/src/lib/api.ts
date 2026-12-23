import type {
  BillingCalendar,
  NewSubscription,
  ReminderRunResult,
  Subscription,
  SubscriptionPatch,
  SubscriptionsClient,
} from "./types";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(
  /\/+$/,
  "",
);

const TIMEOUT_MS = 5_000;

/** El servidor respondió, pero con un error o con algo que no cumple el contrato. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** No hubo respuesta: servidor apagado, sin red, CORS sin habilitar o tiempo agotado. */
export class ApiUnreachableError extends Error {
  constructor() {
    super(`No hay respuesta de ${API_URL}. Comprueba que el servidor esté en marcha.`);
    this.name = "ApiUnreachableError";
  }
}

/** FastAPI envía `detail` como texto o como lista de `{ loc, msg }`. */
function errorMessage(status: number, body: unknown): string {
  if (status === 404) return "No se encontró en el servidor. Puede que ya se haya eliminado.";
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const messages = detail.map((d: { loc?: unknown[]; msg?: string }) =>
      [d.loc?.at(-1), d.msg].filter(Boolean).join(": "),
    );
    if (messages.length > 0) return messages.join(". ");
  }
  return `El servidor respondió con un error (${status}).`;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  let text: string;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    text = await response.text();
  } catch {
    throw new ApiUnreachableError();
  }

  let json: unknown = null;
  let isJson = true;
  try {
    if (text) json = JSON.parse(text);
  } catch {
    isJson = false;
  }
  if (!response.ok) throw new ApiError(errorMessage(response.status, json), response.status);
  if (!isJson) throw unexpected(method, path, response.status);
  return json as T;
}

function unexpected(method: string, path: string, status = 200): ApiError {
  return new ApiError(
    `${method} ${path} devolvió un formato inesperado. ¿Es ${API_URL} el servidor correcto?`,
    status,
  );
}

function isCalendar(value: unknown): value is BillingCalendar {
  const v = value as Partial<BillingCalendar> | null;
  return (
    typeof v?.month === "string" &&
    typeof v.totals === "object" &&
    v.totals !== null &&
    Array.isArray(v.days) &&
    v.days.every((d) => typeof d?.date === "string" && Array.isArray(d.charges))
  );
}

const subscriptionPath = (id: string) => `/subscriptions/${encodeURIComponent(id)}`;

export const api: SubscriptionsClient = {
  async list({ active } = {}) {
    const path = active === undefined ? "/subscriptions" : `/subscriptions?active=${active}`;
    const subscriptions = await request<Subscription[]>("GET", path);
    if (!Array.isArray(subscriptions)) throw unexpected("GET", path);
    return subscriptions;
  },

  create: (data: NewSubscription) => request<Subscription>("POST", "/subscriptions", data),

  update: (id: string, patch: SubscriptionPatch) =>
    request<Subscription>("PATCH", subscriptionPath(id), patch),

  async remove(id: string) {
    await request<null>("DELETE", subscriptionPath(id));
  },

  async calendar(month: string) {
    const path = `/subscriptions/calendar?month=${month}`;
    const calendar = await request<unknown>("GET", path);
    if (!isCalendar(calendar)) throw unexpected("GET", path);
    return calendar;
  },
};

/** Lanza el envío de recordatorios de hoy. La interfaz aún no lo usa. */
export const runReminders = () => request<ReminderRunResult>("POST", "/reminders/run");
