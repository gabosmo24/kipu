"use client";

import { useState, useTransition } from "react";
import { Archive, ChevronRight, RotateCcw, Trash2 } from "lucide-react";
import { restoreIncomeAction, deleteIncomeAction } from "@/app/finanzas/ingresos/actions";
import { mxn, INCOME_TYPE_LABEL } from "@/lib/finanzas/dominio";
import { useConfirm } from "@/components/ui/confirm";
import { fechaMx } from "@/lib/fechas";

export type IngresoArchivado = {
  id: string;
  name: string;
  income_type: string;
  source: string | null;
  amount_monthly: number | null;
  archived_at: string;
};

export default function IngresosArchivados({ ingresos }: { ingresos: IngresoArchivado[] }) {
  const [abierto, setAbierto] = useState(false);
  const [pending, startTransition] = useTransition();
  const confirmar = useConfirm();

  if (ingresos.length === 0) return null;

  return (
    <div className="rounded-panel border border-line bg-surface">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className="flex w-full items-center gap-2 px-4 py-3 text-left"
      >
        <ChevronRight
          size={14}
          className={`text-muted transition-transform ${abierto ? "rotate-90" : ""}`}
        />
        <Archive size={15} className="text-muted" />
        <span className="text-sm font-medium">Fuentes archivadas</span>
        <span className="rounded-full bg-surface-2 px-1.5 text-micro font-semibold text-muted">
          {ingresos.length}
        </span>
        <span className="ml-auto text-xs text-muted">No cuentan en tu ingreso mensual</span>
      </button>

      {abierto && (
        <ul className={`divide-y divide-line border-t border-line ${pending ? "opacity-50" : ""}`}>
          {ingresos.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{i.name}</div>
                <div className="truncate text-xs text-muted">
                  {[INCOME_TYPE_LABEL[i.income_type] ?? i.income_type, i.source]
                    .filter(Boolean)
                    .join(" · ")}
                  {" · archivada "}
                  {fechaMx(i.archived_at)}
                </div>
              </div>
              {i.amount_monthly != null && (
                <span className="shrink-0 font-mono text-sm text-muted">
                  {mxn(i.amount_monthly)}
                </span>
              )}
              <button
                type="button"
                onClick={() => startTransition(() => restoreIncomeAction(i.id))}
                className="inline-flex shrink-0 items-center gap-1 rounded-app border border-accent px-2.5 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent-soft"
              >
                <RotateCcw size={13} /> Restaurar
              </button>
              <button
                type="button"
                onClick={() =>
                  confirmar({
                    titulo: "Borrar definitivamente",
                    mensaje: `¿Borrar la fuente "${i.name}" para siempre? Esto no se puede deshacer.`,
                    peligro: true,
                    confirmLabel: "Borrar para siempre",
                    onConfirm: () => startTransition(() => deleteIncomeAction(i.id)),
                  })
                }
                className="area-toque shrink-0 text-muted transition-colors hover:text-danger"
                aria-label={`Borrar ${i.name}`}
              >
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
