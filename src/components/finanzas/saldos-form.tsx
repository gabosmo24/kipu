"use client";

import { useActionState, useState } from "react";
import { Lock, Pencil, X } from "lucide-react";
import { updateBalancesAction, type SaldosState } from "@/app/finanzas/saldos/actions";
import { KIND_LABEL, ENTITY_LABEL, todayMx, money } from "@/lib/finanzas/dominio";
import type { FinancialAccount } from "@/lib/finanzas/types";

const initial: SaldosState = { ok: false, updated: 0, skipped: 0, errors: [] };
const KIND_ORDER: FinancialAccount["kind"][] = ["debit", "cash", "investment", "credit_card", "loan"];

export default function SaldosForm({ accounts }: { accounts: FinancialAccount[] }) {
  // Bloqueado por defecto: evita mover saldos por error. Se desbloquea con "Editar".
  const [editando, setEditando] = useState(false);
  const [state, formAction, pending] = useActionState(updateBalancesAction, initial);

  const grouped = KIND_ORDER.map((kind) => ({
    kind,
    items: accounts.filter((a) => a.kind === kind),
  })).filter((g) => g.items.length > 0);

  return (
    <form
      action={(fd) => {
        formAction(fd);
        setEditando(false);
      }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center gap-3">
        {editando ? (
          <>
            <label className="text-sm text-muted">Saldos al día:</label>
            <input
              name="as_of"
              type="date"
              defaultValue={todayMx()}
              className="rounded-app border border-line bg-surface px-3 py-1.5 text-sm outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={() => setEditando(false)}
              className="ml-auto inline-flex items-center gap-1.5 rounded-app px-3 py-1.5 text-sm text-muted transition-colors hover:bg-surface-2"
            >
              <X size={15} /> Cancelar
            </button>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5 text-sm text-muted">
              <Lock size={14} /> Saldos bloqueados
            </span>
            <button
              type="button"
              onClick={() => setEditando(true)}
              className="ml-auto inline-flex items-center gap-1.5 rounded-app bg-accent px-3.5 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover"
            >
              <Pencil size={15} /> Editar saldos
            </button>
          </>
        )}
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
                {editando ? (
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
                ) : (
                  <span
                    className={`font-mono text-sm font-medium ${
                      a.balance < 0 ? "text-danger" : ""
                    }`}
                  >
                    {money(a.balance, a.currency)}
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}

      <div className="flex items-center gap-4">
        {editando && (
          <button
            type="submit"
            disabled={pending}
            className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            {pending ? "Guardando…" : "Guardar saldos"}
          </button>
        )}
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
