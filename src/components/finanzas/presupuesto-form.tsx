"use client";

import { useActionState } from "react";
import { saveBudgetsAction, type BudgetState } from "@/app/finanzas/presupuesto/actions";
import { CATEGORIAS, GRUPOS, type Grupo } from "@/lib/finanzas/dominio";
import type { SpendClass } from "@/lib/finanzas/types";

const initial: BudgetState = { ok: false, updated: 0, errors: [] };
const CLASSES: SpendClass[] = ["fijo", "variable", "discrecional", "deuda", "ahorro"];
const CLASS_LABEL: Record<SpendClass, string> = {
  fijo: "Fijo",
  variable: "Variable",
  discrecional: "Discrecional",
  deuda: "Deuda",
  ahorro: "Ahorro",
};

export type BudgetPrefill = Record<string, { monthly: number; cls: SpendClass }>;

export default function PresupuestoForm({
  month,
  prefill,
}: {
  month: string;
  prefill: BudgetPrefill;
}) {
  const [state, formAction, pending] = useActionState(saveBudgetsAction, initial);

  const outCats = CATEGORIAS.filter((c) => c.tone === "out" && c.key !== "traspaso");
  const grupos = [...new Set(outCats.map((c) => c.grupo))];

  return (
    <form action={formAction}>
      <input type="hidden" name="month" value={month} />
      <div className="space-y-6">
        {grupos.map((g) => (
          <section key={g}>
            <h2 className="mb-2 text-sm font-semibold text-muted">{GRUPOS[g as Grupo]}</h2>
            <div className="space-y-2">
              {outCats
                .filter((c) => c.grupo === g)
                .map((c) => {
                  const pf = prefill[c.key];
                  return (
                    <div
                      key={c.key}
                      className="flex items-center gap-3 rounded-app border border-line bg-surface px-3 py-2"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm">{c.label}</span>
                      <select
                        name={`class_${c.key}`}
                        defaultValue={pf?.cls ?? "discrecional"}
                        className="rounded-app border border-line bg-surface px-2 py-1.5 text-xs outline-none focus:border-accent"
                      >
                        {CLASSES.map((cl) => (
                          <option key={cl} value={cl}>
                            {CLASS_LABEL[cl]}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1">
                        <span className="text-sm text-muted">$</span>
                        <input
                          name={`budget_${c.key}`}
                          type="number"
                          step="0.01"
                          defaultValue={pf && pf.monthly > 0 ? pf.monthly.toFixed(2) : ""}
                          placeholder="0"
                          className="w-28 rounded-app border border-line bg-surface px-2 py-1.5 text-right font-mono text-sm outline-none focus:border-accent"
                        />
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>
        ))}
      </div>

      <div className="mt-5 flex items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Guardar presupuesto"}
        </button>
        {state.ok && state.updated > 0 && (
          <span className="text-sm text-success">Guardado ({state.updated} categorías).</span>
        )}
        {state.errors.length > 0 && (
          <span className="text-sm text-danger">{state.errors.join("; ")}</span>
        )}
      </div>
    </form>
  );
}
