"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useEffect, useRef } from "react";
import { transferAction, type TransferState } from "@/app/finanzas/actions";
import { todayMx, esActivo } from "@/lib/finanzas/dominio";
import type { FinancialAccount } from "@/lib/finanzas/types";
import CampoMonto from "@/components/ui/campo-monto";

const initial: TransferState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

export default function TraspasoForm({
  accounts,
  onDone,
}: {
  accounts: FinancialAccount[];
  onDone?: () => void;
}) {
  const [state, formAction, pending] = useActionState(transferAction, initial);
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      onDone?.();
      cerrarModal();
    }
  }, [state, onDone, cerrarModal]);

  const propias = accounts.filter((a) => esActivo(a.kind));

  return (
    <form ref={formRef} action={formAction}>
      <div className="grid grid-cols-1 gap-2">
        <div>
          <label className={labelCls}>Cuenta origen</label>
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
        </div>
        <div>
          <label className={labelCls}>Cuenta destino</label>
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
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelCls}>Monto</label>
            <CampoMonto name="amount" className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Fecha</label>
            <input name="event_date" type="date" defaultValue={todayMx()} className={inputCls} />
          </div>
        </div>
      </div>
      {state.errors.length > 0 && <p role="alert" className="mt-2 text-xs text-danger">{state.errors.join("; ")}</p>}
      <div className="mt-3 flex justify-end">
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
