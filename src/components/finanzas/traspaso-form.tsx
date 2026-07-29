"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { transferAction, type TransferState } from "@/app/finanzas/actions";
import { todayMx } from "@/lib/finanzas/dominio";
import type { FinancialAccount } from "@/lib/finanzas/types";

const initial: TransferState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-accent";

export default function TraspasoForm({ accounts }: { accounts: FinancialAccount[] }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(transferAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  const propias = accounts.filter((a) => a.kind === "debit" || a.kind === "investment");

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-center gap-1.5 rounded-app border border-line px-3 py-2 text-sm text-muted transition-colors hover:border-accent hover:text-text"
      >
        <ArrowLeftRight size={15} /> Traspaso entre cuentas
      </button>
    );
  }

  return (
    <form ref={formRef} action={formAction} className="rounded-xl border border-line bg-surface p-4">
      <h3 className="mb-3 text-sm font-semibold">Traspaso entre cuentas</h3>
      <div className="grid grid-cols-1 gap-2">
        <select name="from_account_id" required defaultValue="" className={inputCls}>
          <option value="" disabled>
            Desde…
          </option>
          {propias.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select name="to_account_id" required defaultValue="" className={inputCls}>
          <option value="" disabled>
            Hacia…
          </option>
          {propias.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-2">
          <input name="amount" type="number" step="0.01" placeholder="Monto" className={inputCls} />
          <input name="event_date" type="date" defaultValue={todayMx()} className={inputCls} />
        </div>
      </div>
      {state.errors.length > 0 && <p className="mt-2 text-xs text-danger">{state.errors.join("; ")}</p>}
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className="rounded-app px-3 py-2 text-sm text-muted hover:bg-surface-2">
          Cancelar
        </button>
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Traspasando…" : "Traspasar"}
        </button>
      </div>
    </form>
  );
}
