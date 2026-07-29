"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveReceivableAction, type ReceivableState } from "@/app/finanzas/cobrar/actions";
import { RECEIVABLE_TYPE_LABEL } from "@/lib/finanzas/dominio";
import type { Receivable } from "@/lib/finanzas/types";
import PlanCobro from "./plan-cobro";
import DeudorInput from "./deudor-input";

const initial: ReceivableState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

export default function CobrarForm({
  receivable,
  deudores = [],
  onDone,
}: {
  /** Si viene, el formulario edita ese por-cobrar. */
  receivable?: Receivable;
  deudores?: string[];
  onDone?: () => void;
}) {
  const editar = !!receivable;
  const [plan, setPlan] = useState<"single" | "msi">(
    receivable?.installments_total && receivable.installments_total > 1 ? "msi" : "single"
  );
  const [monto, setMonto] = useState(receivable ? receivable.amount.toFixed(2) : "");
  const [state, formAction, pending] = useActionState(saveReceivableAction, initial);
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      if (!editar) {
        formRef.current?.reset();
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setMonto("");
      }
      onDone?.();
      cerrarModal();
    }
  }, [state, editar, onDone, cerrarModal]);

  return (
    <form ref={formRef} action={formAction}>
      {receivable && (
        <>
          <input type="hidden" name="id" value={receivable.id} />
          {/* Se conserva el estatus: editar no debe reabrir un cobro parcial. */}
          <input type="hidden" name="status" value={receivable.status} />
        </>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>¿Quién te debe?</label>
          <DeudorInput
            name="debtor_name"
            required
            deudores={deudores}
            defaultValue={receivable?.debtor_name ?? ""}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>{editar ? "Restante" : "Monto"}</label>
        <input
          name="amount"
          type="number"
          step="0.01"
          placeholder={editar ? "Restante (MXN)" : "Monto (MXN)"}
          value={monto}
          onChange={(e) => setMonto(e.target.value)}
          className={inputCls}
        />
        </div>
        <div className="col-span-2">
          <label className={labelCls}>Concepto</label>
          <input
            name="concept"
            required
            defaultValue={receivable?.concept ?? ""}
            placeholder="Concepto"
            autoComplete="off"
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Movimiento</label>
          <select
            name="receivable_type"
            defaultValue={receivable?.receivable_type ?? "liquid"}
            className={inputCls}
          >
            {Object.entries(RECEIVABLE_TYPE_LABEL).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>{plan === "msi" ? "Primer pago" : "Fecha de pago"}</label>
          <input
            name="due_date"
            type="date"
            defaultValue={receivable?.due_date ?? ""}
            className={inputCls}
          />
        </div>
        <PlanCobro
          montoTotal={Number(monto) || null}
          defaultPlan={plan}
          defaultMeses={receivable?.installments_total ?? 3}
          onPlanChange={setPlan}
        />
        {plan === "msi" && (
          <p className="col-span-2 -mt-1 text-[11px] text-muted">
            Se esperará una parcialidad cada mes a partir de esa fecha, hasta
            completarlas o marcarlas como pagadas.
          </p>
        )}
      </div>
      {state.errors.length > 0 && (
        <ul className="mt-3 text-xs text-danger">
          {state.errors.map((e) => (
            <li key={e}>• {e}</li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Guardando…" : editar ? "Guardar cambios" : "Agregar por cobrar"}
        </button>
      </div>
    </form>
  );
}
