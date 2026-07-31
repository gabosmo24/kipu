"use client";

import { useState, useTransition } from "react";
import { Archive, ChevronRight, RotateCcw, Trash2 } from "lucide-react";
import { mxn, RECEIVABLE_TYPE_LABEL } from "@/lib/finanzas/dominio";
import type { Receivable } from "@/lib/finanzas/types";
import {
  restoreReceivableAction,
  deleteReceivableAction,
} from "@/app/finanzas/cobrar/actions";
import { useConfirm } from "@/components/ui/confirm";
import { fechaMx } from "@/lib/fechas";

export type ReceivableArchivado = Receivable & { archived_at: string };

export default function CobrarArchivados({ items }: { items: ReceivableArchivado[] }) {
  const [abierto, setAbierto] = useState(false);
  const [pending, startTransition] = useTransition();
  const confirmar = useConfirm();

  if (items.length === 0) return null;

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
        <span className="text-sm font-medium">Por cobrar archivados</span>
        <span className="rounded-full bg-surface-2 px-1.5 text-micro font-semibold text-muted">
          {items.length}
        </span>
        <span className="ml-auto text-xs text-muted">No cuentan en tu patrimonio</span>
      </button>

      {abierto && (
        <ul className={`divide-y divide-line border-t border-line ${pending ? "opacity-50" : ""}`}>
          {items.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{r.debtor_name}</div>
                <div className="truncate text-xs text-muted">
                  {r.concept} · {RECEIVABLE_TYPE_LABEL[r.receivable_type]}
                  {r.status === "collected" ? " · liquidado" : ""}
                  {" · archivado "}
                  {fechaMx(r.archived_at)}
                </div>
              </div>
              <span className="shrink-0 font-mono text-sm text-muted">{mxn(r.amount)}</span>
              <button
                type="button"
                onClick={() => startTransition(() => restoreReceivableAction(r.id))}
                className="inline-flex shrink-0 items-center gap-1 rounded-app border border-accent px-2.5 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent-soft"
              >
                <RotateCcw size={13} /> Restaurar
              </button>
              <button
                type="button"
                onClick={() =>
                  confirmar({
                    titulo: "Borrar definitivamente",
                    mensaje: `¿Eliminar el por-cobrar de "${r.debtor_name}"? Los cobros registrados se quedan en tus movimientos.`,
                    peligro: true,
                    confirmLabel: "Eliminar",
                    onConfirm: () => startTransition(() => deleteReceivableAction(r.id)),
                  })
                }
                className="area-toque shrink-0 text-muted transition-colors hover:text-danger"
                aria-label={`Eliminar ${r.debtor_name}`}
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
