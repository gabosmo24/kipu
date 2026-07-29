"use client";

import { useActionState, useEffect } from "react";
import { Wallet, CreditCard } from "lucide-react";
import { pagarTareaAction, type PagoTareaState } from "@/app/pendientes/actions";
import { todayMx, money, KIND_LABEL } from "@/lib/finanzas/dominio";
import Modal from "@/components/ui/modal";

const initial: PagoTareaState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-accent";

export type CuentaPago = { id: string; name: string; kind: string; currency: string; balance: number };

// Pregunta de qué cuenta o tarjeta salió el pago y lo registra en Finanzas.
export default function PagarTareaModal({
  open,
  onClose,
  tareaId,
  titulo,
  monto,
  cuentas,
}: {
  open: boolean;
  onClose: () => void;
  tareaId: number;
  titulo: string;
  monto: number | null;
  cuentas: CuentaPago[];
}) {
  const [state, formAction, pending] = useActionState(pagarTareaAction, initial);

  useEffect(() => {
    if (state.ok) onClose();
  }, [state, onClose]);

  const debito = cuentas.filter((c) => c.kind === "debit" || c.kind === "investment");
  const tarjetas = cuentas.filter((c) => c.kind === "credit_card");

  return (
    <Modal open={open} onClose={onClose} title="Registrar pago">
      <form action={formAction}>
        <input type="hidden" name="id" value={tareaId} />
        <p className="mb-3 text-sm text-muted">
          <span className="font-medium text-text">{titulo}</span> — ¿de dónde salió?
        </p>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">Cuenta o tarjeta</label>
            <select name="account_id" required defaultValue="" className={inputCls}>
              <option value="" disabled>
                Elige…
              </option>
              {debito.length > 0 && (
                <optgroup label="Cuentas">
                  {debito.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {money(c.balance, c.currency)}
                    </option>
                  ))}
                </optgroup>
              )}
              {tarjetas.length > 0 && (
                <optgroup label="Tarjetas de crédito">
                  {tarjetas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({KIND_LABEL[c.kind]})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <p className="mt-1 flex items-center gap-1 text-[11px] text-muted">
              <Wallet size={11} /> De una cuenta baja el saldo ·{" "}
              <CreditCard size={11} /> con tarjeta sube la deuda
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Monto</label>
              <input
                name="monto"
                type="number"
                step="0.01"
                required
                defaultValue={monto != null ? monto.toFixed(2) : ""}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Fecha</label>
              <input name="fecha" type="date" defaultValue={todayMx()} className={inputCls} />
            </div>
          </div>
        </div>

        {state.errors.length > 0 && (
          <p className="mt-2 text-xs text-danger">{state.errors.join("; ")}</p>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-app px-3 py-2 text-sm text-muted hover:bg-surface-2">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={pending}
            className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
          >
            {pending ? "Registrando…" : "Registrar pago"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
