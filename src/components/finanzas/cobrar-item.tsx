"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Archive, Check, HandCoins, Pencil, Trash2 } from "lucide-react";
import type { CobroRegistrado, Receivable } from "@/lib/finanzas/types";
import { mxn, RECEIVABLE_TYPE_LABEL, todayMx } from "@/lib/finanzas/dominio";
import {
  archiveReceivableAction,
  collectAction,
  deleteReceivableAction,
  type ReceivableState,
} from "@/app/finanzas/cobrar/actions";
import { useConfirm } from "@/components/ui/confirm";
import SegmentedBar from "@/components/ui/segmented-bar";
import Modal from "@/components/ui/modal";
import CobrarForm from "./cobrar-form";
import CampoMonto from "@/components/ui/campo-monto";

const initial: ReceivableState = { ok: false, errors: [] };
const campoCls =
  "w-full rounded-app border border-line bg-surface px-2 py-1.5 text-sm outline-none focus:border-accent";
const labelCls = "mb-1 block text-micro font-medium text-muted";
type Source = { id: string; name: string };

export default function CobrarItem({
  receivable,
  sources,
  deudores = [],
  cobros = [],
  liquidado = false,
}: {
  receivable: Receivable;
  sources: Source[];
  deudores?: string[];
  /** Cobros ya registrados contra este por-cobrar. */
  cobros?: CobroRegistrado[];
  /** Ya se cobró completo: en vez de cobrar, se archiva o se borra. */
  liquidado?: boolean;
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
          <div
            className={`font-mono text-sm font-semibold ${
              liquidado ? "text-muted line-through" : "text-success"
            }`}
          >
            {mxn(liquidado ? cobros.reduce((s, c) => s + c.amount, 0) : receivable.amount)}
          </div>
          {mensualidad && (
            <div className="text-micro text-muted">{mxn(mensualidad)}/mes</div>
          )}
        </div>
        {liquidado ? (
          <>
            <span className="shrink-0 rounded-full bg-success/10 px-2 py-0.5 text-micro font-medium text-success">
              <Check size={11} className="mr-0.5 inline" /> Liquidado
            </span>
            <button
              type="button"
              onClick={() => startTransition(() => archiveReceivableAction(receivable.id))}
              className="shrink-0 rounded-app border border-line px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:border-accent hover:text-accent"
            >
              <Archive size={12} className="mr-1 inline" /> Archivar
            </button>
          </>
        ) : (
          <>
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
              className="area-toque shrink-0 text-muted transition-colors hover:text-accent"
              aria-label="Editar por cobrar"
            >
              <Pencil size={15} />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => {
            confirmar({
              mensaje: liquidado
                ? `¿Eliminar el por-cobrar de "${receivable.debtor_name}"? Los cobros registrados se quedan en tus movimientos.`
                : `¿Borrar el por-cobrar de "${receivable.debtor_name}"?`,
              peligro: true,
              confirmLabel: liquidado ? "Eliminar" : "Borrar",
              onConfirm: () => startTransition(() => deleteReceivableAction(receivable.id)),
            });
          }}
          className="area-toque shrink-0 text-muted transition-colors hover:text-danger"
          aria-label="Borrar"
        >
          <Trash2 size={15} />
        </button>
      </div>

      {/* Historial: cuándo y a dónde entró cada cobro */}
      {cobros.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1 border-t border-line pt-2">
          {cobros.map((c) => (
            <li key={c.id} className="flex items-center gap-2 text-micro text-muted">
              <Check size={11} className="shrink-0 text-success" />
              <span className="w-16 shrink-0">{c.date}</span>
              <span className="min-w-0 flex-1 truncate">{c.account_name ?? "Sin cuenta"}</span>
              <span className="shrink-0 font-mono font-medium text-success">
                +{mxn(c.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* A meses: avance por parcialidad, como en MSI */}
      {aMeses && !liquidado && (
        <div className="mt-2.5">
          <div className="mb-1 flex items-baseline justify-between text-micro text-muted">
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
            <div className="col-span-2">
              <label className={labelCls}>Cuenta destino</label>
              <select
                name="account_id"
                required
                defaultValue={sources[0]?.id ?? ""}
                className={campoCls}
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
            </div>
            <div>
              <label className={labelCls}>Cantidad</label>
              <CampoMonto
                name="amount"
                max={receivable.amount}
                defaultValue={(mensualidad ?? receivable.amount).toFixed(2)}
                className={campoCls}
              />
            </div>
            <div>
              <label className={labelCls}>Fecha de cobro</label>
              <input name="date" type="date" defaultValue={todayMx()} className={campoCls} />
            </div>
          </div>
          {state.errors.length > 0 && <p role="alert" className="mt-2 text-xs text-danger">{state.errors.join("; ")}</p>}
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-app px-3 py-1 text-xs text-muted transition-colors hover:bg-surface hover:text-text"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={collecting}
              className="rounded-app bg-accent px-3 py-1 text-xs font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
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
        icon="editar"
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
