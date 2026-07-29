"use client";

import { useActionState, useEffect, useRef } from "react";
import { saveMsiPlanAction, type MsiState } from "@/app/finanzas/cuenta/actions";

const initial: MsiState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";

export default function MsiForm({ accountId }: { accountId: string }) {
  const [state, formAction, pending] = useActionState(saveMsiPlanAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="rounded-xl border border-line bg-surface p-4">
      <h3 className="mb-3 text-sm font-semibold">Nueva compra a meses (MSI)</h3>
      <input type="hidden" name="account_id" value={accountId} />
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <input name="plan_name" required placeholder="Concepto (ej. iPhone 15)" autoComplete="off" className={inputCls} />
        </div>
        <input name="amount" type="number" step="0.01" placeholder="Total (MXN)" className={inputCls} />
        <input name="installments_total" type="number" min="1" placeholder="Plazo (meses)" className={inputCls} />
      </div>
      {state.errors.length > 0 && <p className="mt-2 text-xs text-danger">{state.errors.join("; ")}</p>}
      <div className="mt-3 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Registrar MSI"}
        </button>
      </div>
    </form>
  );
}
