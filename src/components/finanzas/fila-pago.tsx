"use client";

import {
  CreditCard,
  Landmark,
  CalendarClock,
  Home,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { AgendaItem } from "@/lib/finanzas/types";
import { money } from "@/lib/finanzas/dominio";
import { useDesplegable, Flecha } from "@/components/ui/desplegable";
import PagoFormInline, { type Source } from "./pago-form-inline";

const ICON: Record<AgendaItem["kind"], LucideIcon> = {
  card: CreditCard,
  loan: Landmark,
  msi: CalendarClock,
  home: Home,
  bolt: Zap,
};

/**
 * Un renglón de la agenda de pagos. Se abre tocándolo en cualquier parte —en el
 * teléfono el botón de "Pagar" es un blanco chico— y el mismo gesto lo cierra.
 * Lo que no lleva cuenta detrás (un servicio anotado a mano) no se abre: no hay
 * nada que capturar ahí.
 */
export default function FilaPago({
  item,
  base,
  sources,
  msi,
}: {
  item: AgendaItem;
  base: string;
  sources: Source[];
  msi?: { planes: number; mensual: number };
}) {
  const d = useDesplegable();
  const Icon = ICON[item.kind];
  const pagable = Boolean(item.account_id);

  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-2.5">
      {/* `flex-wrap` con un mínimo en el nombre: sin eso el bloque del nombre es
          el único que encoge —los demás son `shrink-0`— y en el teléfono el
          renglón se resolvía dejando "BBVA Oro 1318" en "B…". Ahora el monto y
          el botón se van al renglón de abajo antes de llegar a eso. */}
      <div
        {...(pagable ? d.propsFila : {})}
        className={`flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 ${
          pagable ? d.propsFila.className : ""
        }`}
      >
        <span
          className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
            item.tipo === "deuda" ? "bg-danger/10 text-danger" : "bg-surface-2 text-muted"
          }`}
        >
          <Icon size={15} />
        </span>
        <div className="min-w-[10rem] flex-1">
          <div className="truncate text-sm font-medium">{item.name}</div>
          <div className="truncate text-xs text-muted">{item.meta}</div>
        </div>
        <div className="ml-auto shrink-0 font-mono text-sm font-semibold">
          {money(item.amount, base)}
        </div>
        {pagable && (
          <button
            {...d.propsBoton}
            className="inline-flex shrink-0 items-center gap-1 rounded-app border border-accent px-2.5 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent-soft"
          >
            Pagar <Flecha abierto={d.abierto} size={11} />
          </button>
        )}
      </div>

      {pagable && d.abierto && (
        <div {...d.propsPanel} className="w-full">
          <PagoFormInline
            targetId={item.account_id!}
            defaultAmount={item.amount}
            sources={sources}
            msi={msi}
            onCerrar={d.cerrar}
          />
        </div>
      )}
    </li>
  );
}
