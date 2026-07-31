"use client";

import { useActionState, useEffect, useState } from "react";
import { cotejarCreditoAction, type CreditoState } from "@/app/finanzas/creditos/actions";
import { mxn, todayMx } from "@/lib/finanzas/dominio";
import { useModalClose } from "@/components/ui/modal";
import CampoMonto from "@/components/ui/campo-monto";

const inicial: CreditoState = { ok: false, errors: [] };

const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

/**
 * Cotejo con el banco: el saldo real manda sobre lo que Kipu calculaba, y la
 * diferencia queda guardada para ver cuánto se está desviando la estimación.
 */
export default function CreditoCotejarForm({
  accountId,
  estimado,
  pagosHechos,
  modo = "credito",
}: {
  accountId: string;
  estimado: number;
  pagosHechos: number | null;
  modo?: "credito" | "prestamo";
}) {
  const esPrestamoModo = modo === "prestamo";
  const cerrarModal = useModalClose();
  const [state, formAction, pending] = useActionState(cotejarCreditoAction, inicial);
  const [saldo, setSaldo] = useState("");

  useEffect(() => {
    if (state.ok) cerrarModal();
  }, [state, cerrarModal]);

  const nuevo = Number(saldo);
  const dif = saldo.trim() !== "" && Number.isFinite(nuevo) ? nuevo - estimado : null;

  return (
    <form action={formAction}>
      <input type="hidden" name="account_id" value={accountId} />

      <p className="mb-3 rounded-app border border-line bg-surface-2 px-3 py-2 text-xs leading-snug text-muted">
        Kipu calcula hoy <span className="font-mono text-text">{mxn(estimado)}</span>.{" "}
        {esPrestamoModo
          ? "Captura el saldo real que traes con esa persona: ese monto se vuelve el bueno y queda registrado el ajuste."
          : "Captura lo que dice tu app bancaria: ese monto se vuelve el saldo bueno y queda registrado el ajuste."}
      </p>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>
            {esPrestamoModo ? "Saldo real" : "Saldo según el banco"}
          </label>
          <CampoMonto
            name="balance"
            value={saldo}
            onValueChange={setSaldo}
            required
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Fecha del corte</label>
          <input name="as_of" type="date" defaultValue={todayMx()} className={inputCls} />
        </div>
        {!esPrestamoModo && (
          <div>
            <label className={labelCls}>Pagos hechos (opcional)</label>
            <input
              name="payments_made"
              type="number"
              min="0"
              max="600"
              defaultValue={pagosHechos ?? ""}
              className={inputCls}
            />
          </div>
        )}
        <div>
          <label className={labelCls}>Nota (opcional)</label>
          <input name="nota" placeholder="Ej. estado de cuenta de julio" className={inputCls} autoComplete="off" />
        </div>
      </div>

      {dif !== null && dif !== 0 && (
        <p className="mt-3 text-xs text-muted">
          Diferencia contra lo estimado:{" "}
          <span className={`font-mono ${dif > 0 ? "text-danger" : "text-success"}`}>
            {dif > 0 ? "+" : "−"}
            {mxn(Math.abs(dif))}
          </span>
          {dif > 0 ? " (debes más de lo que Kipu calculaba)" : " (debes menos)"}
        </p>
      )}

      {state.errors.length > 0 && (
        <p role="alert" className="mt-3 text-xs text-danger">{state.errors.join("; ")}</p>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => cerrarModal()}
          className="rounded-app px-3 py-2 text-sm text-muted hover:bg-surface-2"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Ajustando…" : "Guardar corte"}
        </button>
      </div>
    </form>
  );
}
