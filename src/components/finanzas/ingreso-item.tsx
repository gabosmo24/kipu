"use client";

import { useTransition } from "react";
import { Banknote, Archive } from "lucide-react";
import type { IncomeStream } from "@/lib/finanzas/types";
import { mxn, INCOME_TYPE_LABEL } from "@/lib/finanzas/dominio";
import { archiveIncomeAction } from "@/app/finanzas/ingresos/actions";
import { useConfirm } from "@/components/ui/confirm";

export default function IngresoItem({ income }: { income: IncomeStream }) {
  const [pending, startTransition] = useTransition();
  const confirmar = useConfirm();

  return (
    <li
      className={`group flex items-center gap-3 rounded-app border border-line bg-surface px-3 py-2.5 transition-opacity ${
        pending ? "opacity-50" : ""
      }`}
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-success/10 text-success">
        <Banknote size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{income.name}</div>
        <div className="truncate text-xs text-muted">
          {INCOME_TYPE_LABEL[income.income_type]}
          {income.source ? ` · ${income.source}` : ""}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className="font-mono text-sm font-semibold text-success">
          {income.amount_monthly != null ? `${mxn(income.amount_monthly)}` : "—"}
        </div>
        <div className="text-micro text-muted">al mes</div>
      </div>
      <button
        type="button"
        onClick={() => {
          confirmar({
            mensaje: `¿Archivar el ingreso "${income.name}"?`,
            peligro: true,
            confirmLabel: "Archivar",
            onConfirm: () => startTransition(() => archiveIncomeAction(income.id)),
          });
        }}
        className="area-toque shrink-0 text-muted opacity-60 transition-opacity hover:text-danger hover:opacity-100 group-hover:opacity-100"
        aria-label="Archivar ingreso"
      >
        <Archive size={15} />
      </button>
    </li>
  );
}
