"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useRef, useState } from "react";
import { saveReceivableAction, type ReceivableState } from "@/app/finanzas/cobrar/actions";
import { RECEIVABLE_TYPE_LABEL } from "@/lib/finanzas/dominio";
import type { Receivable } from "@/lib/finanzas/types";
import PlanCobro from "./plan-cobro";
import DeudorInput from "./deudor-input";
import CampoMonto from "@/components/ui/campo-monto";
import Campo, { campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const initial: ReceivableState = { ok: false, errors: [] };
export default function CobrarForm({
  receivable,
  deudores = [],
  onDone,
}: {
  /** Si viene, el formulario edita ese por-cobrar. */
  receivable?: Receivable;
  deudores?: string[];
  onDone?: () => void;
}) {
  const editar = !!receivable;
  const [plan, setPlan] = useState<"single" | "msi">(
    receivable?.installments_total && receivable.installments_total > 1 ? "msi" : "single"
  );
  const [monto, setMonto] = useState(receivable ? receivable.amount.toFixed(2) : "");
  const [state, formAction, pending] = useActionState(saveReceivableAction, initial);
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);
  useAlGuardar(state, () => {
    avisar.exito(editar ? "Por cobrar actualizado" : "Por cobrar registrado");
    if (!editar) {
      formRef.current?.reset();
      setMonto("");
    }
    onDone?.();
    cerrarModal();
  });

  return (
    <form ref={formRef} action={formAction}>
      {receivable && (
        <>
          <input type="hidden" name="id" value={receivable.id} />
          {/* Se conserva el estatus: editar no debe reabrir un cobro parcial. */}
          <input type="hidden" name="status" value={receivable.status} />
        </>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Campo label="¿Quién te debe?" error={state.campos?.debtor_name}>
          {/* `DeudorInput` guarda su valor en estado propio: sobrevive al
              reseteo de React 19 sin sembrarle nada. */}
          <DeudorInput
            name="debtor_name"
            required
            deudores={deudores}
            defaultValue={receivable?.debtor_name ?? ""}
            className={campoCls}
          />
        </Campo>
        <Campo label={editar ? "Restante" : "Monto"} error={state.campos?.amount}>
        <CampoMonto
          name="amount"
          placeholder={editar ? "Restante (MXN)" : "Monto (MXN)"}
          value={monto}
          onValueChange={setMonto}
          className={campoCls}
        />
        </Campo>
        <Campo label="Concepto" className="col-span-2" error={state.campos?.concept}>
          <input
            maxLength={120}
            name="concept"
            required
            key={`concepto-${state.intento ?? 0}`}
            defaultValue={state.valores?.concept ?? receivable?.concept ?? ""}
            placeholder="Concepto"
            autoComplete="off"
            className={campoCls}
          />
        </Campo>
        <Campo label="Movimiento">
          <select
            name="receivable_type"
            key={`tipo-${state.intento ?? 0}`}
            defaultValue={
              state.valores?.receivable_type ?? receivable?.receivable_type ?? "liquid"
            }
            className={campoCls}
          >
            {Object.entries(RECEIVABLE_TYPE_LABEL).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </Campo>
        <Campo label={plan === "msi" ? "Primer pago" : "Fecha de pago"}>
          <input
            name="due_date"
            type="date"
            key={`vence-${state.intento ?? 0}`}
            defaultValue={state.valores?.due_date ?? receivable?.due_date ?? ""}
            className={campoCls}
          />
        </Campo>
        <PlanCobro
          montoTotal={Number(monto) || null}
          defaultPlan={plan}
          defaultMeses={receivable?.installments_total ?? 3}
          onPlanChange={setPlan}
          error={state.campos?.installments_total}
        />
        {plan === "msi" && (
          <p className="col-span-2 -mt-1 text-micro text-muted">
            Se esperará una parcialidad cada mes a partir de esa fecha, hasta
            completarlas o marcarlas como pagadas.
          </p>
        )}
      </div>
      {/* Aquí abajo ya solo cae lo que no es de ningún campo. */}
      <MensajeError errores={state.errors} />
      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className={clasesBoton()}
        >
          {pending ? "Guardando…" : editar ? "Guardar cambios" : "Agregar por cobrar"}
        </button>
      </div>
    </form>
  );
}
