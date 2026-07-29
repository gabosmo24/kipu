"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { HandCoins, Pencil, Trash2 } from "lucide-react";
import type { Receivable } from "@/lib/finanzas/types";
import { mxn, RECEIVABLE_TYPE_LABEL, todayMx } from "@/lib/finanzas/dominio";
import {
  collectAction,
  deleteReceivableAction,
  type ReceivableState,
} from "@/app/finanzas/cobrar/actions";
import { useConfirm } from "@/components/ui/confirm";
import SegmentedBar from "@/components/ui/segmented-bar";
import Modal from "@/components/ui/modal";
import CobrarForm from "./cobrar-form";

const initial: ReceivableState = { ok: false, errors: [] };
type Source = { id: string; name: string };

export default function CobrarItem({
  receivable,
  sources,
  deudores = [],
}: {
  receivable: Receivable;
  sources: Source[];
  deudores?: string[];
}) {
  const [open, setOpen] = useState(false);
  const [editar, setEditar] = useState(false);
  const [pending, startTransition] = useTransition();
  const [state, formAction, collecting] = useActionState(collectAction, initial);
  const confirmar = useConfirm();

  // Cobro a meses: la mensualidad es lo que resta entre los meses pendientes.
  const mesesPendientes = receivable.installments_total
    ? Math.max(1, receivable.installments_total - receivable.installments_paid)
    : 0;
  const mensualidad = mesesPendientes > 1 ? receivable.amount / mesesPendientes : null;
  const aMeses = (receivable.installments_total ?? 0) > 1;
  const siguiente = (receivable.installments_paid ?? 0) + 1;

  // Colapsar al cobrar con éxito (reacción a Server Action; keyeado por `state`).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (state.ok) setOpen(false);
  }, [state]);

  return (
    <li className={`rounded-app border border-line bg-surface px-3 py-2.5 ${pending ? "opacity-50" : ""}`}>
      <div className="flex items-center gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-success/10 text-success">
          <HandCoins size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{receivable.debtor_name}</div>
          <div className="truncate text-xs text-muted">
            {receivable.concept} · {RECEIVABLE_TYPE_LABEL[receivable.receivable_type]}
            {receivable.installments_total
              ? ` · ${receivable.installments_paid}/${receivable.installments_total} meses`
              : ""}
            {receivable.status === "partial" ? " · parcial" : ""}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-mono text-sm font-semibold text-success">
            {mxn(receivable.amount)}
          </div>
          {mensualidad && (
            <div className="text-[11px] text-muted">{mxn(mensualidad)}/mes</div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="shrink-0 rounded-app border border-accent px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent-soft"
        >
          {aMeses ? "Cobrar parcialidad" : "Cobrar"}
        </button>
        <button
          type="button"
          onClick={() => setEditar(true)}
          className="shrink-0 text-muted transition-colors hover:text-accent"
          aria-label="Editar por cobrar"
        >
          <Pencil size={15} />
        </button>
        <button
          type="button"
          onClick={() => {
            confirmar({
              mensaje: `¿Borrar el por-cobrar de "${receivable.debtor_name}"?`,
              peligro: true,
              confirmLabel: "Borrar",
              onConfirm: () => startTransition(() => deleteReceivableAction(receivable.id)),
            });
          }}
          className="shrink-0 text-muted transition-colors hover:text-danger"
          aria-label="Borrar"
        >
          <Trash2 size={15} />
        </button>
      </div>

      {/* A meses: avance por parcialidad, como en MSI */}
      {aMeses && (
        <div className="mt-2.5">
          <div className="mb-1 flex items-baseline justify-between text-[11px] text-muted">
            <span>
              {receivable.installments_paid}/{receivable.installments_total} pagadas
              {mensualidad ? ` · ${mxn(mensualidad)} c/u` : ""}
            </span>
            <span>
              {receivable.due_date
                ? `Parcialidad ${siguiente} el ${receivable.due_date}`
                : `Sigue la parcialidad ${siguiente}`}
            </span>
          </div>
          <SegmentedBar
            total={receivable.installments_total!}
            paid={receivable.installments_paid}
          />
        </div>
      )}

      {open && (
        <form action={formAction} className="mt-2 rounded-app border border-line bg-surface-2 p-3">
          <input type="hidden" name="receivable_id" value={receivable.id} />
          <div className="grid grid-cols-2 gap-2">
            <select
              name="account_id"
              required
              defaultValue={sources[0]?.id ?? ""}
              className="col-span-2 rounded-app border border-line bg-surface px-2 py-1.5 text-sm outline-none focus:border-accent"
            >
              <option value="" disabled>
                Cobrar a…
              </option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              name="amount"
              type="number"
              step="0.01"
              max={receivable.amount}
              defaultValue={(mensualidad ?? receivable.amount).toFixed(2)}
              className="rounded-app border border-line bg-surface px-2 py-1.5 text-sm outline-none focus:border-accent"
            />
            <input
              name="date"
              type="date"
              defaultValue={todayMx()}
              className="rounded-app border border-line bg-surface px-2 py-1.5 text-sm outline-none focus:border-accent"
            />
          </div>
          {state.errors.length > 0 && <p className="mt-2 text-xs text-danger">{state.errors.join("; ")}</p>}
          <div className="mt-2 flex justify-end">
            <button
              type="submit"
              disabled={collecting}
              className="rounded-app bg-accent px-3 py-1 text-xs font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
            >
              {collecting ? "Cobrando…" : "Confirmar cobro"}
            </button>
          </div>
        </form>
      )}

      <Modal
        open={editar}
        onClose={() => setEditar(false)}
        title={`Editar ${receivable.debtor_name}`}
      >
        <CobrarForm
          receivable={receivable}
          deudores={deudores}
          onDone={() => setEditar(false)}
        />
      </Modal>
    </li>
  );
}
