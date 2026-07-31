"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveCardTxnAction, type CardTxnState } from "@/app/finanzas/cuenta/actions";
import { todayMx } from "@/lib/finanzas/dominio";
import CampoMonto from "@/components/ui/campo-monto";
import { useProyectosAgenda } from "@/components/agenda/proyectos-context";

const initial: CardTxnState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

export default function CardTxnForm({ accountId }: { accountId: string }) {
  const proyectos = useProyectosAgenda();
  const [kind, setKind] = useState<"charge" | "payment">("charge");
  const [state, formAction, pending] = useActionState(saveCardTxnAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="rounded-panel border border-line bg-surface p-4">
      <input type="hidden" name="account_id" value={accountId} />
      <input type="hidden" name="kind" value={kind} />
      <div className="mb-3 flex gap-1 rounded-app bg-surface-2 p-1">
        {(["charge", "payment"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            className={`flex-1 rounded-chip px-2 py-1 text-xs font-medium transition-colors ${
              kind === k ? "bg-surface text-text shadow-reposo" : "text-muted"
            }`}
          >
            {k === "charge" ? "Cargo" : "Pago"}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className={labelCls}>Comercio / concepto</label>
          <input name="merchant" placeholder="Ej. Amazon" autoComplete="off" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Monto</label>
          <CampoMonto name="amount" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Fecha</label>
          <input name="txn_date" type="date" defaultValue={todayMx()} className={inputCls} />
        </div>
        {/* Un cargo puede ser gasto de un proyecto; un pago de la tarjeta no. */}
        {kind === "charge" && proyectos.length > 0 && (
          <div className="col-span-2">
            <label className={labelCls}>Proyecto (opcional)</label>
            <select name="proyecto_id" defaultValue="" className={inputCls}>
              <option value="">Sin proyecto</option>
              {proyectos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      {state.errors.length > 0 && <p role="alert" className="mt-2 text-xs text-danger">{state.errors.join("; ")}</p>}
      <div className="mt-3 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Registrar"}
        </button>
      </div>
    </form>
  );
}
