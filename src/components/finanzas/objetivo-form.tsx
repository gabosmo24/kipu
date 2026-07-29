"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveGoalAction, type GoalState } from "@/app/finanzas/presupuesto/actions";
import { GOAL_TYPE_LABEL, esActivo } from "@/lib/finanzas/dominio";
import { useCategorias } from "./categorias-context";
import type { FinancialAccount } from "@/lib/finanzas/types";

const initial: GoalState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

export default function ObjetivoForm({ accounts }: { accounts: FinancialAccount[] }) {
  const [type, setType] = useState("ahorro");
  const [state, formAction, pending] = useActionState(saveGoalAction, initial);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  const isDebt = type === "pagar_deuda";
  const isReduce = type === "reducir_gasto";
  const outCats = useCategorias().filter((c) => c.tone === "out" && c.key !== "traspaso");

  return (
    <form ref={formRef} action={formAction} className="rounded-xl border border-line bg-surface p-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className={labelCls}>Nombre</label>
          <input name="name" required placeholder="Ej. Fondo de emergencia" autoComplete="off" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Tipo de objetivo</label>
        <select name="goal_type" value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>
          {Object.entries(GOAL_TYPE_LABEL).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        </div>
        <div>
          <label className={labelCls}>{isDebt ? "Meta (opcional)" : "Monto objetivo"}</label>
          <input name="target" type="number" step="0.01" placeholder="0.00" className={inputCls} />
        </div>

        {isReduce ? (
          <div className="col-span-2">
            <label className={labelCls}>Categoría a reducir</label>
          <select name="category" defaultValue="" className={inputCls}>
            <option value="">Categoría a reducir</option>
            {outCats.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
          </div>
        ) : (
          <div className="col-span-2">
            <label className={labelCls}>¿Sobre qué cuenta?</label>
          <select name="account_id" defaultValue="" className={inputCls}>
            <option value="">{isDebt ? "Toda la deuda" : "Todos los activos"}</option>
            {accounts
              .filter((a) => (isDebt ? a.kind === "credit_card" || a.kind === "loan" : esActivo(a.kind)))
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
          </div>
        )}
        <div className="col-span-2">
          <label className={labelCls}>Fecha objetivo (opcional)</label>
          <input name="target_date" type="date" className={inputCls} />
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
          {pending ? "Guardando…" : "Crear objetivo"}
        </button>
      </div>
    </form>
  );
}
