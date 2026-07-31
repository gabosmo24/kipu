"use client";

import { useActionState, useEffect } from "react";
import {
  guardarDatosCreditoAction,
  type CreditoState,
} from "@/app/finanzas/creditos/actions";
import { CREDIT_TYPES } from "@/lib/finanzas/dominio";
import { useModalClose } from "@/components/ui/modal";
import CampoMonto from "@/components/ui/campo-monto";
import type { FinancialAccount } from "@/lib/finanzas/types";

const inicial: CreditoState = { ok: false, errors: [] };

const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

/**
 * Datos del crédito. Todo es dato capturado: la tasa y el CAT son informativos
 * (Kipu no calcula intereses con ellos) y la próxima mensualidad es la que dice
 * el banco. El saldo se mueve solo con los pagos y los cortes.
 */
export default function CreditoDatosForm({ cuenta }: { cuenta: FinancialAccount }) {
  const cerrarModal = useModalClose();
  const [state, formAction, pending] = useActionState(guardarDatosCreditoAction, inicial);

  useEffect(() => {
    if (state.ok) cerrarModal();
  }, [state, cerrarModal]);

  return (
    <form action={formAction}>
      <input type="hidden" name="account_id" value={cuenta.id} />

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Tipo de crédito</label>
          <select
            name="credit_type"
            defaultValue={cuenta.credit_type ?? "personal"}
            className={inputCls}
          >
            {CREDIT_TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Monto original del crédito</label>
          <CampoMonto
            name="total_principal"
            defaultValue={cuenta.total_principal ? cuenta.total_principal.toFixed(2) : ""}
            className={inputCls}
          />
        </div>

        <div className="col-span-2">
          <label className={labelCls}>Saldo para liquidar hoy</label>
          <CampoMonto
            name="balance"
            defaultValue={cuenta.balance.toFixed(2)}
            className={inputCls}
          />
          <p className="mt-1 text-micro leading-snug text-muted">
            Es el saldo que se muestra en toda la app. Si lo cambias aquí queda registrado como un
            cotejo con tu banco.
          </p>
        </div>

        <div>
          <label className={labelCls}>Próxima mensualidad</label>
          <CampoMonto
            name="next_due_amount"
            defaultValue={
              cuenta.next_due_amount != null
                ? cuenta.next_due_amount.toFixed(2)
                : cuenta.installment_amount != null
                  ? cuenta.installment_amount.toFixed(2)
                  : ""
            }
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Fecha del próximo pago</label>
          <input
            name="next_due_date"
            type="date"
            defaultValue={cuenta.next_due_date ?? ""}
            className={inputCls}
          />
        </div>

        <div>
          <label className={labelCls}>Plazo total (meses)</label>
          <input
            name="installments_total"
            type="number"
            min="1"
            max="600"
            defaultValue={cuenta.installments_total ?? ""}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Pagos que llevas</label>
          <input
            name="installments_paid"
            type="number"
            min="0"
            max="600"
            defaultValue={cuenta.installments_paid ?? ""}
            className={inputCls}
          />
        </div>

        <div>
          <label className={labelCls}>Día de pago</label>
          <input
            name="due_day"
            type="number"
            min="1"
            max="31"
            defaultValue={cuenta.due_day ?? ""}
            className={inputCls}
          />
        </div>
        <div className="hidden sm:block" aria-hidden />

        <div>
          <label className={labelCls}>Tasa de interés anual (%)</label>
          <input
            name="interest_rate"
            type="number"
            step="0.01"
            min="0"
            max="200"
            defaultValue={cuenta.interest_rate_tia ?? ""}
            placeholder="Ej. 10.25"
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>CAT (%)</label>
          <input
            name="interest_rate_cat"
            type="number"
            step="0.01"
            min="0"
            max="200"
            defaultValue={cuenta.interest_rate_cat ?? ""}
            placeholder="Ej. 11.90"
            className={inputCls}
          />
        </div>
        <p className="col-span-2 text-micro leading-snug text-muted">
          La tasa y el CAT son solo para tenerlos a la vista: Kipu no calcula intereses ni proyecta
          pagos. Tu saldo se mueve con los pagos que registras y con el cotejo contra tu banco.
        </p>
      </div>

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
          {pending ? "Guardando…" : "Guardar datos"}
        </button>
      </div>
    </form>
  );
}
