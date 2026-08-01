"use client";

import { useState, useTransition } from "react";
import { Pencil, Repeat, Trash2 } from "lucide-react";
import type { FinancialAccount, RecurringItem } from "@/lib/finanzas/types";
import { mxn } from "@/lib/finanzas/dominio";
import { useCategoriaMap } from "./categorias-context";
import { deleteRecurringAction } from "@/app/finanzas/recurrentes/actions";
import { useConfirm } from "@/components/ui/confirm";
import Modal from "@/components/ui/modal";
import RecurrenteForm from "./recurrente-form";

export default function RecurrenteItem({
  item,
  accounts = [],
}: {
  item: RecurringItem;
  accounts?: FinancialAccount[];
}) {
  const [pending, startTransition] = useTransition();
  const [editar, setEditar] = useState(false);
  const confirmar = useConfirm();
  const inflow = item.flow === "inflow";
  const cat = useCategoriaMap().get(item.category);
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
          {item.account_name ? ` · ${item.account_name}` : ""}
        </div>
      </div>
      <div className={`shrink-0 font-mono text-sm font-semibold ${inflow ? "text-success" : "text-danger"}`}>
        {inflow ? "+" : "−"}
        {mxn(item.amount)}
      </div>
      <button
        type="button"
        onClick={() => setEditar(true)}
        className="area-toque shrink-0 text-muted opacity-60 transition-opacity hover:text-accent hover:opacity-100 group-hover:opacity-100"
        aria-label="Editar recurrente"
      >
        <Pencil size={15} />
      </button>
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
        className="area-toque shrink-0 text-muted opacity-60 transition-opacity hover:text-danger hover:opacity-100 group-hover:opacity-100"
        aria-label="Borrar recurrente"
      >
        <Trash2 size={15} />
      </button>
      <Modal
        open={editar}
        onClose={() => setEditar(false)}
        title={`Editar ${item.name}`}
        icon="editar"
      >
        <RecurrenteForm item={item} accounts={accounts} onDone={() => setEditar(false)} />
      </Modal>
    </li>
  );
}
