"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveReceivableAction, type ReceivableState } from "@/app/finanzas/cobrar/actions";
import { RECEIVABLE_TYPE_LABEL } from "@/lib/finanzas/dominio";
import PlanCobro from "./plan-cobro";
import DeudorInput from "./deudor-input";

const initial: ReceivableState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";

export default function CobrarForm({
  deudores = [],
  onDone,
}: {
  deudores?: string[];
  onDone?: () => void;
}) {
  const [monto, setMonto] = useState("");
  const [state, formAction, pending] = useActionState(saveReceivableAction, initial);
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMonto("");
      onDone?.();
      cerrarModal();
    }
  }, [state, onDone, cerrarModal]);

  return (
    <form ref={formRef} action={formAction}>
      <div className="grid grid-cols-2 gap-3">
        <DeudorInput name="debtor_name" required deudores={deudores} className={inputCls} />
        <input
          name="amount"
          type="number"
          step="0.01"
          placeholder="Monto (MXN)"
          value={monto}
          onChange={(e) => setMonto(e.target.value)}
          className={inputCls}
        />
        <div className="col-span-2">
          <input name="concept" required placeholder="Concepto" autoComplete="off" className={inputCls} />
        </div>
        <select name="receivable_type" defaultValue="liquid" className={inputCls}>
          {Object.entries(RECEIVABLE_TYPE_LABEL).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        <input name="due_date" type="date" className={inputCls} />
        <PlanCobro montoTotal={Number(monto) || null} />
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
          {pending ? "Guardando…" : "Agregar por cobrar"}
        </button>
      </div>
    </form>
  );
}
