"use client";

import { useActionState } from "react";
import {
  guardarDatosCreditoAction,
  type CreditoState,
} from "@/app/finanzas/creditos/actions";
import { CREDIT_TYPES } from "@/lib/finanzas/dominio";
import { useModalClose } from "@/components/ui/modal";
import CampoMonto from "@/components/ui/campo-monto";
import type { FinancialAccount } from "@/lib/finanzas/types";
import { campoCls, etiquetaCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const inicial: CreditoState = { ok: false, errors: [] };

/**
 * Datos del crédito. Todo es dato capturado: la tasa y el CAT son informativos
 * (Kipu no calcula intereses con ellos) y la próxima mensualidad es la que dice
 * el banco. El saldo se mueve solo con los pagos y los cortes.
 */
export default function CreditoDatosForm({ cuenta }: { cuenta: FinancialAccount }) {
  const cerrarModal = useModalClose();
  const [state, formAction, pending] = useActionState(guardarDatosCreditoAction, inicial);

  useAlGuardar(state, () => {
    cerrarModal();
    avisar.exito("Datos del crédito guardados");
  });

  return (
    <form action={formAction}>
      <input type="hidden" name="account_id" value={cuenta.id} />

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={etiquetaCls}>Tipo de crédito</label>
          <select
            name="credit_type"
            defaultValue={cuenta.credit_type ?? "personal"}
            className={campoCls}
          >
            {CREDIT_TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={etiquetaCls}>Monto original del crédito</label>
          <CampoMonto
            name="total_principal"
            defaultValue={cuenta.total_principal ? cuenta.total_principal.toFixed(2) : ""}
            className={campoCls}
          />
        </div>

        <div className="col-span-2">
          <label className={etiquetaCls}>Saldo para liquidar hoy</label>
          <CampoMonto
            name="balance"
            defaultValue={cuenta.balance.toFixed(2)}
            className={campoCls}
          />
          <p className="mt-1 text-micro leading-snug text-muted">
            Es el saldo que se muestra en toda la app. Si lo cambias aquí queda registrado como un
            cotejo con tu banco.
          </p>
        </div>

        <div>
          <label className={etiquetaCls}>Próxima mensualidad</label>
          <CampoMonto
            name="next_due_amount"
            defaultValue={
              cuenta.next_due_amount != null
                ? cuenta.next_due_amount.toFixed(2)
                : cuenta.installment_amount != null
                  ? cuenta.installment_amount.toFixed(2)
                  : ""
            }
            className={campoCls}
          />
        </div>
        <div>
          <label className={etiquetaCls}>Fecha del próximo pago</label>
          <input
            name="next_due_date"
            type="date"
            defaultValue={cuenta.next_due_date ?? ""}
            className={campoCls}
          />
        </div>

        <div>
          <label className={etiquetaCls}>Plazo total (meses)</label>
          <input
            name="installments_total"
            type="number"
            min="1"
            max="600"
            defaultValue={cuenta.installments_total ?? ""}
            className={campoCls}
          />
        </div>
        <div>
          <label className={etiquetaCls}>Pagos que llevas</label>
          <input
            name="installments_paid"
            type="number"
            min="0"
            max="600"
            defaultValue={cuenta.installments_paid ?? ""}
            className={campoCls}
          />
        </div>

        <div>
          <label className={etiquetaCls}>Día de pago</label>
          <input
            name="due_day"
            type="number"
            min="1"
            max="31"
            defaultValue={cuenta.due_day ?? ""}
            className={campoCls}
          />
        </div>
        <div className="hidden sm:block" aria-hidden />

        <div>
          <label className={etiquetaCls}>Tasa de interés anual (%)</label>
          <input
            name="interest_rate"
            type="number"
            step="0.01"
            min="0"
            max="200"
            defaultValue={cuenta.interest_rate_tia ?? ""}
            placeholder="Ej. 10.25"
            className={campoCls}
          />
        </div>
        <div>
          <label className={etiquetaCls}>CAT (%)</label>
          <input
            name="interest_rate_cat"
            type="number"
            step="0.01"
            min="0"
            max="200"
            defaultValue={cuenta.interest_rate_cat ?? ""}
            placeholder="Ej. 11.90"
            className={campoCls}
          />
        </div>
        <p className="col-span-2 text-micro leading-snug text-muted">
          La tasa y el CAT son solo para tenerlos a la vista: Kipu no calcula intereses ni proyecta
          pagos. Tu saldo se mueve con los pagos que registras y con el cotejo contra tu banco.
        </p>
      </div>

      <MensajeError errores={state.errors} />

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
          className={clasesBoton()}
        >
          {pending ? "Guardando…" : "Guardar datos"}
        </button>
      </div>
    </form>
  );
}
