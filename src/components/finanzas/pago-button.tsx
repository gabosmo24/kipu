"use client";

import { useActionState, useEffect, useState } from "react";
import { payAction, type PayState } from "@/app/finanzas/pagos/actions";
import { mxn, todayMx } from "@/lib/finanzas/dominio";

const initial: PayState = { ok: false, errors: [] };

type Source = { id: string; name: string; balance: number };

const campoCls =
  "w-full rounded-app border border-line bg-surface px-2 py-1.5 text-sm outline-none focus:border-accent";
const labelCls = "mb-1 block text-[11px] font-medium text-muted";

export default function PagoButton({
  targetId,
  defaultAmount,
  sources,
  msi,
}: {
  targetId: string;
  defaultAmount: number;
  sources: Source[];
  /** MSI activos de esta tarjeta, para avanzarlos al pagar. */
  msi?: { planes: number; mensual: number };
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(payAction, initial);

  // Colapsar el form cuando la acción de pago termina con éxito. Reacción a la
  // finalización de una Server Action async: caso legítimo de efecto (keyeado
  // por identidad de `state`, así reabrir después no se vuelve a cerrar solo).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (state.ok) setOpen(false);
  }, [state]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="shrink-0 rounded-app border border-accent px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent-soft"
      >
        Pagar
      </button>
    );
  }

  return (
    <form
      action={formAction}
      className="mt-2 w-full rounded-app border border-line bg-surface-2 p-3"
    >
      <input type="hidden" name="target_id" value={targetId} />
      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2">
          <label className={labelCls}>Cuenta de origen</label>
          <select name="source_id" required defaultValue={sources[0]?.id ?? ""} className={campoCls}>
            <option value="" disabled>
              Pagar desde…
            </option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {mxn(s.balance)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Cantidad</label>
          <input
            name="amount"
            type="number"
            step="0.01"
            defaultValue={defaultAmount > 0 ? defaultAmount.toFixed(2) : ""}
            placeholder="0.00"
            className={campoCls}
          />
        </div>
        <div>
          <label className={labelCls}>Fecha de pago</label>
          <input name="date" type="date" defaultValue={todayMx()} className={campoCls} />
        </div>
        {msi && msi.planes > 0 && (
          <p className="col-span-2 rounded-app border border-line bg-surface px-2.5 py-2 text-[11px] leading-snug text-muted">
            Esta tarjeta trae {msi.planes} compra{msi.planes === 1 ? "" : "s"} a meses (
            {mxn(msi.mensual)} este mes), ya incluidas en lo que debes. Si pagas el total
            requerido, esas mensualidades se marcan solas.
          </p>
        )}
      </div>
      {state.errors.length > 0 && (
        <p className="mt-2 text-xs text-danger">{state.errors.join("; ")}</p>
      )}
      <div className="mt-2 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-app px-2 py-1 text-xs text-muted hover:bg-surface"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-3 py-1 text-xs font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Pagando…" : "Confirmar pago"}
        </button>
      </div>
    </form>
  );
}
