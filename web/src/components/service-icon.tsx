import Image from "next/image";
import { serviceInitial, serviceLogo } from "@/lib/services";

/** Decorativo: el nombre del servicio siempre va escrito al lado o en la etiqueta del botón. */
export function ServiceIcon({ name, className }: { name: string; className: string }) {
  const logo = serviceLogo(name);

  return (
    <span
      aria-hidden
      className={`relative grid shrink-0 place-items-center overflow-hidden bg-surface font-semibold text-ink after:absolute after:inset-0 after:rounded-[inherit] after:border after:border-line ${className}`}
    >
      {logo ? (
        <Image src={logo} alt="" width={96} height={96} loading="eager" unoptimized />
      ) : (
        serviceInitial(name)
      )}
    </span>
  );
}
