import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CYCLE_LABEL } from "@/lib/format";
import { parseAmountInput } from "@/lib/money";
import type { BillingCycle, NewSubscription, Subscription } from "@/lib/types";

export type DialogTarget =
  | { kind: "create"; date: string }
  | { kind: "edit"; subscription: Subscription };

type FieldErrors = Partial<Record<keyof NewSubscription, string>>;

const CYCLES: BillingCycle[] = ["monthly", "yearly", "weekly"];

/** Mismas reglas que docs/SPEC.md, para avisar antes de enviar. */
function validate(form: FormData): { values: NewSubscription; errors: FieldErrors } {
  const text = (key: string) => String(form.get(key) ?? "").trim();
  const errors: FieldErrors = {};

  const amount = parseAmountInput(text("amount"));
  const currency = text("currency").toUpperCase();
  const reminder = text("reminder_days_before");

  if (!text("name")) errors.name = "Escribe un nombre.";
  if (amount === null) errors.amount = "Escribe un importe como 9,99. Usa 0 si es una prueba.";
  if (!/^[A-Z]{3}$/.test(currency)) errors.currency = "Tres letras, como EUR.";
  if (!text("next_billing_date")) errors.next_billing_date = "Elige una fecha.";
  if (!/^\d{1,3}$/.test(reminder)) errors.reminder_days_before = "Un número de 0 a 999.";

  return {
    errors,
    values: {
      name: text("name"),
      amount: amount ?? "",
      currency,
      billing_cycle: text("billing_cycle") as BillingCycle,
      next_billing_date: text("next_billing_date"),
      reminder_days_before: Number(reminder),
      category: text("category") || null,
      source: "manual",
      active: form.get("active") === "on",
    },
  };
}

export function SubscriptionDialog({
  target,
  categories,
  onClose,
  onSave,
  onDelete,
}: {
  target: DialogTarget;
  categories: string[];
  onClose: () => void;
  onSave: (values: NewSubscription, existing: Subscription | null) => Promise<void>;
  onDelete: (subscription: Subscription) => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const existing = target.kind === "edit" ? target.subscription : null;
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setFailure(null);
    try {
      await action();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Algo ha fallado. Inténtalo de nuevo.");
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const { values, errors } = validate(new FormData(form));
    setErrors(errors);
    const firstInvalid = Object.keys(errors)[0];
    if (firstInvalid) {
      form.querySelector<HTMLInputElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }
    // El origen no se edita: una suscripción detectada en Gmail lo sigue siendo.
    void run(() => onSave({ ...values, source: existing?.source ?? "manual" }, existing));
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto rounded-card bg-paper px-5 pt-5 text-ink shadow-dialog backdrop:bg-ink/30 sm:px-7 sm:pt-7"
    >
      <h2 id="dialog-title" className="text-xl font-semibold tracking-tight">
        {existing ? `Editar ${existing.name}` : "Añadir suscripción"}
      </h2>
      {existing?.source === "gmail" && (
        <p className="mt-1 text-ink-soft">Detectada a partir de un recibo de Gmail.</p>
      )}

      <form noValidate onSubmit={submit} className="mt-5 grid grid-cols-6 gap-4">
        <Field className="col-span-6" id="name" label="Nombre" error={errors.name}>
          {(props) => <input {...props} defaultValue={existing?.name} autoFocus autoComplete="off" />}
        </Field>
        <Field className="col-span-4" id="amount" label="Importe" error={errors.amount}>
          {(props) => (
            <input
              {...props}
              defaultValue={existing?.amount.replace(".", ",")}
              inputMode="decimal"
              placeholder="9,99"
              autoComplete="off"
            />
          )}
        </Field>
        <Field className="col-span-2" id="currency" label="Moneda" error={errors.currency}>
          {(props) => (
            <input
              {...props}
              className="field uppercase"
              defaultValue={existing?.currency ?? "EUR"}
              maxLength={3}
              autoComplete="off"
              spellCheck={false}
            />
          )}
        </Field>

        <fieldset className="col-span-6">
          <legend className="mb-1.5 text-sm font-medium">Se cobra</legend>
          <div className="grid grid-cols-3 rounded-control bg-surface p-1">
            {CYCLES.map((cycle) => (
              <label
                key={cycle}
                className="flex min-h-10 cursor-pointer items-center justify-center rounded-[9px] text-ink-soft has-checked:bg-paper has-checked:font-semibold has-checked:text-ink has-checked:shadow-badge has-focus-visible:outline-2 has-focus-visible:outline-ink"
              >
                <input
                  type="radio"
                  name="billing_cycle"
                  value={cycle}
                  defaultChecked={cycle === (existing?.billing_cycle ?? "monthly")}
                  className="sr-only"
                />
                {CYCLE_LABEL[cycle]}
              </label>
            ))}
          </div>
        </fieldset>

        <Field
          className="col-span-6 sm:col-span-3"
          id="next_billing_date"
          label="Fecha de cobro"
          hint="Los siguientes se calculan desde este día."
          error={errors.next_billing_date}
        >
          {(props) => (
            <input
              {...props}
              type="date"
              min="2000-01-01"
              max="9999-12-31"
              defaultValue={
                target.kind === "edit" ? target.subscription.next_billing_date : target.date
              }
            />
          )}
        </Field>
        <Field
          className="col-span-6 sm:col-span-3"
          id="reminder_days_before"
          label="Días de antelación del aviso"
          hint="Con 0, avisa el mismo día."
          error={errors.reminder_days_before}
        >
          {(props) => (
            <input
              {...props}
              type="number"
              min={0}
              max={999}
              defaultValue={existing?.reminder_days_before ?? 3}
            />
          )}
        </Field>
        <Field className="col-span-6" id="category" label="Categoría (opcional)">
          {(props) => (
            <>
              <input
                {...props}
                list="categories"
                defaultValue={existing?.category ?? ""}
                autoComplete="off"
              />
              <datalist id="categories">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </>
          )}
        </Field>

        <label className="col-span-6 flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            name="active"
            defaultChecked={existing?.active ?? true}
            className="size-5 accent-ink"
          />
          <span>
            <span className="font-medium">Activa</span>
            <span className="block text-sm text-ink-soft">
              Si la pausas, no cuenta en los totales ni envía avisos.
            </span>
          </span>
        </label>

        {failure && (
          <p role="alert" className="col-span-6 font-medium text-danger">
            {failure}
          </p>
        )}

        <div className="sticky bottom-0 col-span-6 flex flex-wrap items-center gap-2 border-t border-line bg-paper py-4">
          {existing && confirming ? (
            <>
              <p className="mr-auto">¿Eliminar {existing.name}? No se puede deshacer.</p>
              <button
                type="button"
                className="btn btn-soft"
                disabled={busy}
                onClick={() => setConfirming(false)}
              >
                Conservar
              </button>
              <button
                type="button"
                autoFocus
                className="btn bg-danger text-paper"
                disabled={busy}
                onClick={() => void run(() => onDelete(existing))}
              >
                {busy ? "Eliminando…" : "Eliminar"}
              </button>
            </>
          ) : (
            <>
              {existing && (
                <button
                  type="button"
                  className="btn btn-soft text-danger"
                  disabled={busy}
                  onClick={() => setConfirming(true)}
                >
                  Eliminar
                </button>
              )}
              <button
                type="button"
                className="btn btn-soft ml-auto"
                disabled={busy}
                onClick={onClose}
              >
                Cancelar
              </button>
              <button type="submit" className="btn btn-solid" disabled={busy}>
                {busy ? "Guardando…" : existing ? "Guardar cambios" : "Añadir suscripción"}
              </button>
            </>
          )}
        </div>
      </form>
    </dialog>
  );
}

interface ControlProps {
  id: string;
  name: string;
  className: string;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
}

function Field({
  id,
  label,
  hint,
  error,
  className,
  children,
}: {
  id: keyof NewSubscription;
  label: string;
  hint?: string;
  error?: string;
  className: string;
  children: (props: ControlProps) => ReactNode;
}) {
  const note = error ?? hint;
  const noteId = `${id}-note`;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children({
        id,
        name: id,
        className: "field",
        "aria-invalid": Boolean(error),
        "aria-describedby": note ? noteId : undefined,
      })}
      {note && (
        <p id={noteId} className={`mt-1 text-sm ${error ? "text-danger" : "text-ink-soft"}`}>
          {note}
        </p>
      )}
    </div>
  );
}
