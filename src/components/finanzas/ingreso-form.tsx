"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useEffect, useRef } from "react";
import { saveIncomeAction, type IngresoState } from "@/app/finanzas/ingresos/actions";
import { INCOME_TYPE_LABEL } from "@/lib/finanzas/dominio";
import CampoMonto from "@/components/ui/campo-monto";

const initial: IngresoState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

export default function IngresoForm({ onDone }: { onDone?: () => void }) {
  const [state, formAction, pending] = useActionState(saveIncomeAction, initial);
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      onDone?.();
      cerrarModal();
    }
  }, [state, onDone, cerrarModal]);

  return (
    <form ref={formRef} action={formAction}>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className={labelCls}>Nombre</label>
          <input name="name" required placeholder="Ej. Nómina, Consultoría…" autoComplete="off" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Monto mensual</label>
          <CampoMonto name="amount_monthly" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Tipo</label>
          <select name="income_type" defaultValue="fixed" className={inputCls}>
            {Object.entries(INCOME_TYPE_LABEL).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label className={labelCls}>Quién te paga (opcional)</label>
          <input name="source" placeholder="Ej. GFC" autoComplete="off" className={inputCls} />
        </div>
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
          {pending ? "Guardando…" : "Agregar ingreso"}
        </button>
      </div>
    </form>
  );
}
