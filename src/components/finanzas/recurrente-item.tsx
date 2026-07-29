"use client";

import { useTransition } from "react";
import { Repeat, Trash2 } from "lucide-react";
import type { RecurringItem } from "@/lib/finanzas/types";
import { mxn, CATEGORIA_MAP } from "@/lib/finanzas/dominio";
import { deleteRecurringAction } from "@/app/finanzas/recurrentes/actions";
import { useConfirm } from "@/components/ui/confirm";

export default function RecurrenteItem({ item }: { item: RecurringItem }) {
  const [pending, startTransition] = useTransition();
  const confirmar = useConfirm();
  const inflow = item.flow === "inflow";
  const cat = CATEGORIA_MAP.get(item.category);
  const dias =
    item.cadence === "biweekly"
      ? `días ${item.day_of_month} y ${item.day_of_month_2}`
      : `día ${item.day_of_month}`;

  return (
    <li
      className={`group flex items-center gap-3 rounded-app border border-line bg-surface px-3 py-2.5 transition-opacity ${
        pending ? "opacity-50" : ""
      }`}
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-2 text-muted">
        <Repeat size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{item.name}</div>
        <div className="truncate text-xs text-muted">
          {cat ? `${cat.label} · ` : ""}
          {item.cadence === "biweekly" ? "Quincenal" : "Mensual"} · {dias}
        </div>
      </div>
      <div className={`shrink-0 font-mono text-sm font-semibold ${inflow ? "text-success" : "text-text"}`}>
        {inflow ? "+" : "−"}
        {mxn(item.amount)}
      </div>
      <button
        type="button"
        onClick={() => {
          confirmar({
            mensaje: `¿Borrar el recurrente "${item.name}"?`,
            peligro: true,
            confirmLabel: "Borrar",
            onConfirm: () => startTransition(() => deleteRecurringAction(item.id)),
          });
        }}
        className="shrink-0 text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
        aria-label="Borrar recurrente"
      >
        <Trash2 size={15} />
      </button>
    </li>
  );
}
