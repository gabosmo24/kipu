"use client";

import { useActionState, useEffect, useRef } from "react";
import { saveMsiPlanAction, type MsiState } from "@/app/finanzas/cuenta/actions";
import { useModalClose } from "@/components/ui/modal";
import CampoMonto from "@/components/ui/campo-monto";

const initial: MsiState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

export type TarjetaOpcion = { id: string; name: string; institution: string | null };

export default function MsiForm({
  accountId,
  tarjetas,
  onDone,
}: {
  /** Fijo cuando se crea desde el detalle de una tarjeta. */
  accountId?: string;
  /** Lista para elegir en qué tarjeta se carga (desde la página de MSI). */
  tarjetas?: TarjetaOpcion[];
  onDone?: () => void;
}) {
  const [state, formAction, pending] = useActionState(saveMsiPlanAction, initial);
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
      {accountId && <input type="hidden" name="account_id" value={accountId} />}
      <div className="grid grid-cols-2 gap-3">
        {!accountId && (
          <div className="col-span-2">
            <label className={labelCls}>Tarjeta donde se carga</label>
            <select name="account_id" required defaultValue="" className={inputCls}>
              <option value="" disabled>
                Elige la tarjeta…
              </option>
              {(tarjetas ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.institution ? ` · ${t.institution}` : ""}
                </option>
              ))}
            </select>
            <p className="mt-1 text-micro text-muted">
              La mensualidad se sumará al pago de esa tarjeta cada mes.
            </p>
          </div>
        )}
        <div className="col-span-2">
          <label className={labelCls}>Concepto</label>
          <input name="plan_name" required placeholder="Ej. iPhone 15" autoComplete="off" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Total (MXN)</label>
          <CampoMonto name="amount" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Plazo (meses)</label>
          <input name="installments_total" type="number" min="1" className={inputCls} />
        </div>
      </div>
      {state.errors.length > 0 && <p role="alert" className="mt-2 text-xs text-danger">{state.errors.join("; ")}</p>}
      <div className="mt-4 flex justify-end">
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
