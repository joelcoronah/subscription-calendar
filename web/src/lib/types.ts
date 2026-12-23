/** Modelo y contrato REST definidos en docs/SPEC.md. */

export type BillingCycle = "weekly" | "monthly" | "yearly";
export type SubscriptionSource = "manual" | "gmail";

export interface Subscription {
  id: string;
  name: string;
  /** String decimal ("9.99"): nunca se convierte a float para operar. */
  amount: string;
  /** ISO 4217, tres letras mayúsculas. */
  currency: string;
  billing_cycle: BillingCycle;
  /** YYYY-MM-DD. Ancla desde la que se proyectan los cobros. */
  next_billing_date: string;
  reminder_days_before: number;
  category: string | null;
  source: SubscriptionSource;
  active: boolean;
}

export type NewSubscription = Omit<Subscription, "id">;
export type SubscriptionPatch = Partial<NewSubscription>;

/** Un cobro proyectado, tal como lo devuelve el calendario. */
export interface CalendarCharge {
  subscription_id: string;
  name: string;
  amount: string;
  currency: string;
}

export interface CalendarDay {
  /** YYYY-MM-DD */
  date: string;
  charges: CalendarCharge[];
}

/** Respuesta de GET /subscriptions/calendar. Solo incluye suscripciones activas. */
export interface BillingCalendar {
  /** YYYY-MM */
  month: string;
  /** Solo días con cobros, ordenados por fecha. */
  days: CalendarDay[];
  /** Moneda → string decimal. */
  totals: Record<string, string>;
}

export interface ReminderRunResult {
  date: string;
  sent: string[];
  failed: string[];
}

/** Lo que necesita la interfaz. Lo cumplen la API real y el modo demo. */
export interface SubscriptionsClient {
  list(options?: { active?: boolean }): Promise<Subscription[]>;
  create(data: NewSubscription): Promise<Subscription>;
  update(id: string, patch: SubscriptionPatch): Promise<Subscription>;
  remove(id: string): Promise<void>;
  calendar(month: string): Promise<BillingCalendar>;
}
