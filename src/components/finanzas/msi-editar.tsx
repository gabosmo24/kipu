"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Merge, Pencil, Trash2 } from "lucide-react";
import { mxn } from "@/lib/finanzas/dominio";
import type { InstallmentPlan } from "@/lib/finanzas/types";
import {
  updateMsiPlanAction,
  desparcializarMsiAction,
  deleteMsiPlanAction,
  type MsiEditState,
} from "@/app/finanzas/cuenta/actions";
import Modal, { useModalClose } from "@/components/ui/modal";
import { useConfirm } from "@/components/ui/confirm";
import type { TarjetaOpcion } from "./msi-form";
import CampoMonto from "@/components/ui/campo-monto";

const initial: MsiEditState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

function Form({
  plan,
  tarjetas,
  onDone,
}: {
  plan: InstallmentPlan;
  tarjetas: TarjetaOpcion[];
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState(updateMsiPlanAction, initial);
  const [otro, startTransition] = useTransition();
  const [total, setTotal] = useState(plan.total_balance.toFixed(2));
  const [plazo, setPlazo] = useState(String(plan.installments_total));
  const [pagadas, setPagadas] = useState(String(plan.installments_paid));
  const cerrarModal = useModalClose();
  const confirmar = useConfirm();

  useEffect(() => {
    if (state.ok) {
      onDone();
      cerrarModal();
    }
  }, [state, onDone, cerrarModal]);

  const nPlazo = Math.max(1, Number(plazo) || 1);
  const nPagadas = Math.min(Math.max(0, Number(pagadas) || 0), nPlazo);
  const mensual = (Number(total) || 0) / nPlazo;
  const restante = (nPlazo - nPagadas) * mensual;
  const yaUnico = plan.installments_total - plan.installments_paid <= 1;

  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={plan.id} />
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className={labelCls}>Concepto</label>
          <input name="plan_name" required defaultValue={plan.plan_name} className={inputCls} />
        </div>
        <div className="col-span-2">
          <label className={labelCls}>Tarjeta donde se carga</label>
          <select name="account_id" defaultValue={plan.account_id ?? ""} className={inputCls}>
            <option value="">Sin tarjeta</option>
            {tarjetas.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.institution ? ` · ${t.institution}` : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Total de la compra</label>
          <CampoMonto
            name="amount"
            value={total}
            onValueChange={setTotal}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Plazo (meses)</label>
          <input
            name="installments_total"
            type="number"
            min="1"
            max="60"
            value={plazo}
            onChange={(e) => setPlazo(e.target.value)}
            className={inputCls}
          />
        </div>
        <div className="col-span-2">
          <label className={labelCls}>Mensualidades ya pagadas</label>
          <input
            name="installments_paid"
            type="number"
            min="0"
            max={nPlazo}
            value={pagadas}
            onChange={(e) => setPagadas(e.target.value)}
            className={inputCls}
          />
          <p className="mt-1 text-micro text-muted">
            Para capturar una compra que ya venías pagando (ej. vas en el mes 3 de 6).
          </p>
        </div>
      </div>

      <p className="mt-3 rounded-app border border-line bg-surface-2 px-3 py-2 text-micro text-muted">
        Quedaría en <span className="font-mono text-text">{mxn(mensual)}</span> al mes ·{" "}
        {nPagadas}/{nPlazo} pagadas ·{" "}
        <span className="font-mono text-danger">{mxn(restante)}</span> por pagar.
      </p>

      {state.errors.length > 0 && (
        <p role="alert" className="mt-2 text-xs text-danger">{state.errors.join("; ")}</p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={otro || yaUnico}
          onClick={() =>
            confirmar({
              titulo: "Desparcializar",
              mensaje: `Se junta lo que resta (${mxn(restante)}) en un solo pago pendiente, en vez de seguir mes a mes. ¿Continuar?`,
              confirmLabel: "Desparcializar",
              onConfirm: () =>
                startTransition(async () => {
                  await desparcializarMsiAction(plan.id);
                  onDone();
                  cerrarModal();
                }),
            })
          }
          className="inline-flex items-center gap-1.5 rounded-app border border-line px-2.5 py-1.5 text-xs text-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-40"
        >
          <Merge size={13} /> Desparcializar
        </button>
        <button
          type="button"
          disabled={otro}
          onClick={() =>
            confirmar({
              mensaje: `¿Borrar la compra a meses "${plan.plan_name}"?`,
              peligro: true,
              confirmLabel: "Borrar",
              onConfirm: () =>
                startTransition(async () => {
                  await deleteMsiPlanAction(plan.id);
                  onDone();
                  cerrarModal();
                }),
            })
          }
          className="inline-flex items-center gap-1.5 rounded-app px-2.5 py-1.5 text-xs text-muted transition-colors hover:text-danger"
        >
          <Trash2 size={13} /> Borrar
        </button>
        <button
          type="submit"
          disabled={pending}
          className="ml-auto rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50 active:scale-[0.98]"
        >
          {pending ? "Guardando…" : "Guardar cambios"}
        </button>
      </div>
    </form>
  );
}

/** Lápiz + pop-up para editar una compra a meses. */
export default function MsiEditar({
  plan,
  tarjetas = [],
}: {
  plan: InstallmentPlan;
  tarjetas?: TarjetaOpcion[];
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="area-toque shrink-0 text-muted transition-colors hover:text-accent"
        aria-label={`Editar ${plan.plan_name}`}
      >
        <Pencil size={15} />
      </button>
      <Modal
        open={abierto}
        onClose={() => setAbierto(false)}
        title={`Editar ${plan.plan_name}`}
        icon="editar"
        wide
      >
        <Form plan={plan} tarjetas={tarjetas} onDone={() => setAbierto(false)} />
      </Modal>
    </>
  );
}
