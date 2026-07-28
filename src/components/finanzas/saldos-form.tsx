"use client";

import { useActionState } from "react";
import { updateBalancesAction, type SaldosState } from "@/app/finanzas/saldos/actions";
import { KIND_LABEL, ENTITY_LABEL, todayMx } from "@/lib/finanzas/dominio";
import type { FinancialAccount } from "@/lib/finanzas/types";

const initial: SaldosState = { ok: false, updated: 0, skipped: 0, errors: [] };
const KIND_ORDER: FinancialAccount["kind"][] = ["debit", "investment", "credit_card", "loan"];

export default function SaldosForm({ accounts }: { accounts: FinancialAccount[] }) {
  const [state, formAction, pending] = useActionState(updateBalancesAction, initial);

  const grouped = KIND_ORDER.map((kind) => ({
    kind,
    items: accounts.filter((a) => a.kind === kind),
  })).filter((g) => g.items.length > 0);

  return (
    <form action={formAction} className="space-y-6">
      <div className="flex items-center gap-3">
        <label className="text-sm text-muted">Saldos al día:</label>
        <input
          name="as_of"
          type="date"
          defaultValue={todayMx()}
          className="rounded-app border border-line bg-surface px-3 py-1.5 text-sm outline-none focus:border-accent"
        />
      </div>

      {grouped.map((g) => (
        <section key={g.kind}>
          <h2 className="mb-2 text-sm font-semibold text-muted">{KIND_LABEL[g.kind]}</h2>
          <div className="space-y-2">
            {g.items.map((a) => (
              <div
                key={a.id}
                className="flex items-center gap-3 rounded-app border border-line bg-surface px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{a.name}</div>
                  <div className="truncate text-xs text-muted">
                    {[a.institution, ENTITY_LABEL[a.entity]].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-sm text-muted">$</span>
                  <input
                    name={`balance_${a.id}`}
                    type="number"
                    step="0.01"
                    defaultValue={a.balance.toFixed(2)}
                    className="w-32 rounded-app border border-line bg-surface px-2 py-1.5 text-right font-mono text-sm outline-none focus:border-accent"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Guardar saldos"}
        </button>
        {state.ok && (state.updated > 0 || state.skipped > 0) && (
          <span className="text-sm text-success">
            {state.updated} actualizada{state.updated === 1 ? "" : "s"}
            {state.skipped > 0 ? `, ${state.skipped} sin cambio` : ""}.
          </span>
        )}
        {state.errors.length > 0 && (
          <span className="text-sm text-danger">{state.errors.join("; ")}</span>
        )}
      </div>
    </form>
  );
}
