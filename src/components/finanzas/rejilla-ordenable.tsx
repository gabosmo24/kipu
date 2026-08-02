"use client";

import { useTransition } from "react";
import ListaOrdenable, { Asa } from "@/components/ui/lista-ordenable";
import { reordenarCuentasAction } from "@/app/finanzas/actions";

/**
 * La rejilla de tarjetas, acomodable arrastrando.
 *
 * Es `ListaOrdenable` con el asa vestida para el plástico: sobre el degradado
 * los íconos van oscuros y no con los tonos del tema. Tener aquí una segunda
 * configuración de SortableJS era exactamente cómo se despegan las cosas.
 */

/** El asa de una tarjeta. Solo se pinta dentro de una rejilla ordenable. */
export function AsaOrden({ oscuro = true }: { oscuro?: boolean }) {
  return (
    <Asa
      className={
        oscuro ? "text-slate-600! hover:bg-white/70! hover:text-slate-900!" : undefined
      }
    />
  );
}

export default function RejillaOrdenable({
  tarjetas,
  className = "",
}: {
  /** Cada tarjeta ya pintada, con su id al lado. En el orden del servidor. */
  tarjetas: Array<{ id: string; nodo: React.ReactNode }>;
  className?: string;
}) {
  const [, startTransition] = useTransition();
  return (
    <ListaOrdenable
      zona="cuenta"
      as="div"
      className={className}
      items={tarjetas}
      onOrden={(ids) => startTransition(() => reordenarCuentasAction(ids))}
    />
  );
}
