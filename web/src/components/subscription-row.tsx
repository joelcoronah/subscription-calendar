import { formatMoney } from "@/lib/format";
import type { Subscription } from "@/lib/types";
import { ServiceIcon } from "./service-icon";

/** Fila de cualquier lista: icono, nombre, detalle e importe. Al pulsarla se edita. */
export function SubscriptionRow({
  subscription,
  detail,
  onEdit,
}: {
  subscription: Subscription;
  detail: string;
  onEdit: (subscription: Subscription) => void;
}) {
  const { name, amount, currency } = subscription;

  return (
    <button
      type="button"
      onClick={() => onEdit(subscription)}
      className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3.5 rounded-control px-2 py-2.5 text-left hover:bg-ink/4"
    >
      <ServiceIcon name={name} className="size-10 rounded-[11px] text-lg" />
      <span className="min-w-0 flex-1">
        <span className="sr-only">Editar </span>
        <span className="block truncate font-semibold">{name}</span>
        <span className="block truncate text-sm text-ink-soft">{detail}</span>
      </span>
      <span className="font-semibold tabular-nums">{formatMoney(amount, currency)}</span>
    </button>
  );
}
