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
import Campo, { campoCls } from "@/components/ui/campo";
import CampoNumero from "@/components/ui/campo-numero";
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

      {/* `key` por intento: React 19 resetea el formulario al terminar la
          acción, así que sin remontar los campos con los valores devueltos
          un error de validación te borraría todo lo tecleado. */}
      <div className="grid grid-cols-2 gap-3" key={state.intento ?? 0}>
        <Campo label="Tipo de crédito">
          <select
            name="credit_type"
            defaultValue={state.valores?.credit_type ?? cuenta.credit_type ?? "personal"}
            className={campoCls}
          >
            {CREDIT_TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </Campo>
        <Campo label="Monto original del crédito">
          <CampoMonto
            name="total_principal"
            defaultValue={
              state.valores?.total_principal ??
              (cuenta.total_principal ? cuenta.total_principal.toFixed(2) : "")
            }
            className={campoCls}
          />
        </Campo>

        <Campo label="Saldo para liquidar hoy" error={state.campos?.balance} className="col-span-2">
          <CampoMonto
            name="balance"
            defaultValue={state.valores?.balance ?? cuenta.balance.toFixed(2)}
            className={campoCls}
          />
          <p className="mt-1 text-micro leading-snug text-muted">
            Es el saldo que se muestra en toda la app. Si lo cambias aquí queda registrado como un
            cotejo con tu banco.
          </p>
        </Campo>

        <Campo label="Próxima mensualidad">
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
        </Campo>
        <Campo label="Fecha del próximo pago">
          <input
            name="next_due_date"
            type="date"
            defaultValue={state.valores?.next_due_date ?? cuenta.next_due_date ?? ""}
            className={campoCls}
          />
        </Campo>

        <Campo label="Plazo total (meses)" error={state.campos?.installments_total}>
          <CampoNumero
            maxLength={3}
            name="installments_total"
            defaultValue={state.valores?.installments_total ?? cuenta.installments_total ?? ""}
            className={campoCls}
          />
        </Campo>
        <Campo label="Pagos que llevas" error={state.campos?.installments_paid}>
          <CampoNumero
            maxLength={3}
            name="installments_paid"
            defaultValue={state.valores?.installments_paid ?? cuenta.installments_paid ?? ""}
            className={campoCls}
          />
        </Campo>

        <Campo label="Día de pago" error={state.campos?.due_day}>
          <CampoNumero
            maxLength={2}
            name="due_day"
            defaultValue={state.valores?.due_day ?? cuenta.due_day ?? ""}
            className={campoCls}
          />
        </Campo>
        <div className="hidden sm:block" aria-hidden />

        <Campo label="Tasa de interés anual (%)" error={state.campos?.interest_rate}>
          <CampoNumero decimales={2}
            maxLength={6}
            name="interest_rate"
            defaultValue={state.valores?.interest_rate ?? cuenta.interest_rate_tia ?? ""}
            placeholder="Ej. 10.25"
            className={campoCls}
          />
        </Campo>
        <Campo label="CAT (%)" error={state.campos?.interest_rate_cat}>
          <CampoNumero decimales={2}
            maxLength={6}
            name="interest_rate_cat"
            defaultValue={state.valores?.interest_rate_cat ?? cuenta.interest_rate_cat ?? ""}
            placeholder="Ej. 11.90"
            className={campoCls}
          />
        </Campo>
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
