"use client";

import { useState, useTransition } from "react";
import { Archive, ChevronRight, RotateCcw, Trash2 } from "lucide-react";
import { restoreAccountAction, deleteAccountAction } from "@/app/finanzas/actions";
import { money, KIND_LABEL } from "@/lib/finanzas/dominio";
import { useConfirm } from "@/components/ui/confirm";
import { fechaMx } from "@/lib/fechas";

export type CuentaArchivada = {
  id: string;
  name: string;
  kind: string;
  institution: string | null;
  currency: string;
  balance: number;
  archived_at: string;
};

export default function CuentasArchivadas({ cuentas }: { cuentas: CuentaArchivada[] }) {
  const [abierto, setAbierto] = useState(false);
  const [pending, startTransition] = useTransition();
  const confirmar = useConfirm();

  if (cuentas.length === 0) return null;

  return (
    <div className="rounded-panel border border-line bg-surface">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className="flex w-full items-center gap-2 px-4 py-3 text-left"
      >
        <ChevronRight size={14} className={`text-muted transition-transform ${abierto ? "rotate-90" : ""}`} />
        <Archive size={15} className="text-muted" />
        <span className="text-sm font-medium">Cuentas archivadas</span>
        <span className="rounded-full bg-surface-2 px-1.5 text-micro font-semibold text-muted">
          {cuentas.length}
        </span>
        <span className="ml-auto text-xs text-muted">
          No cuentan en tu patrimonio ni en el flujo
        </span>
      </button>

      {abierto && (
        <ul className={`divide-y divide-line border-t border-line ${pending ? "opacity-50" : ""}`}>
          {cuentas.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{c.name}</div>
                <div className="truncate text-xs text-muted">
                  {[KIND_LABEL[c.kind] ?? c.kind, c.institution].filter(Boolean).join(" · ")}
                  {" · archivada "}
                  {fechaMx(c.archived_at)}
                </div>
              </div>
              <span className="shrink-0 font-mono text-sm text-muted">
                {money(c.balance, c.currency)}
              </span>
              <button
                type="button"
                onClick={() => startTransition(() => restoreAccountAction(c.id))}
                className="inline-flex shrink-0 items-center gap-1 rounded-app border border-accent px-2.5 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent-soft"
              >
                <RotateCcw size={13} /> Restaurar
              </button>
              <button
                type="button"
                onClick={() =>
                  confirmar({
                    titulo: "Borrar definitivamente",
                    mensaje: `¿Borrar "${c.name}" para siempre? Sus movimientos se conservan pero quedarán sin cuenta. Esto no se puede deshacer.`,
                    peligro: true,
                    confirmLabel: "Borrar para siempre",
                    onConfirm: () => startTransition(() => deleteAccountAction(c.id)),
                  })
                }
                className="area-toque shrink-0 text-muted transition-colors hover:text-danger"
                aria-label={`Borrar ${c.name}`}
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
