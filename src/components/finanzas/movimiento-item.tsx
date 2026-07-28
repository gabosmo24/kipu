"use client";

import { useTransition } from "react";
import { ArrowDownLeft, ArrowUpRight, Trash2 } from "lucide-react";
import type { Movimiento } from "@/lib/finanzas/types";
import { mxn, CATEGORIA_MAP } from "@/lib/finanzas/dominio";
import { deleteMovimientoAction } from "@/app/finanzas/actions";

export default function MovimientoItem({ mov }: { mov: Movimiento }) {
  const [pending, startTransition] = useTransition();
  const inflow = mov.event_type === "inflow";
  const cat = mov.category ? CATEGORIA_MAP.get(mov.category) : null;

  return (
    <li
      className={`group flex items-center gap-3 rounded-app border border-line bg-surface px-3 py-2.5 transition-opacity ${
        pending ? "opacity-50" : ""
      }`}
    >
      <span
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
          inflow ? "bg-success/10 text-success" : "bg-danger/10 text-danger"
        }`}
      >
        {inflow ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
      </span>

      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{mov.name}</div>
        <div className="truncate text-xs text-muted">
          {mov.event_date}
          {cat ? ` · ${cat.label}` : ""}
          {mov.account_name ? ` · ${mov.account_name}` : ""}
        </div>
      </div>

      <div
        className={`shrink-0 font-mono text-sm font-semibold ${
          inflow ? "text-success" : "text-text"
        }`}
      >
        {inflow ? "+" : "−"}
        {mxn(Math.abs(mov.amount ?? 0))}
      </div>

      <button
        type="button"
        onClick={() => {
          if (confirm(`¿Borrar "${mov.name}"?`))
            startTransition(() => deleteMovimientoAction(mov.id));
        }}
        className="shrink-0 text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
        aria-label="Borrar movimiento"
      >
        <Trash2 size={15} />
      </button>
    </li>
  );
}
