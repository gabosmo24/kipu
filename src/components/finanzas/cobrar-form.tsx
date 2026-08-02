"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveReceivableAction, type ReceivableState } from "@/app/finanzas/cobrar/actions";
import { RECEIVABLE_TYPE_LABEL } from "@/lib/finanzas/dominio";
import type { Receivable } from "@/lib/finanzas/types";
import PlanCobro from "./plan-cobro";
import DeudorInput from "./deudor-input";
import CampoMonto from "@/components/ui/campo-monto";
import { campoCls, etiquetaCls } from "@/components/ui/campo";
import { clasesBoton } from "@/components/ui/boton";
import { avisar } from "@/components/ui/avisar";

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
  useEffect(() => {
    if (state.ok) {
      avisar.exito(editar ? "Por cobrar actualizado" : "Por cobrar registrado");
      if (!editar) {
        formRef.current?.reset();
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setMonto("");
      }
      onDone?.();
      cerrarModal();
    }
  }, [state, editar, onDone, cerrarModal]);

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
        <div>
          <label className={etiquetaCls}>¿Quién te debe?</label>
          <DeudorInput
            name="debtor_name"
            required
            deudores={deudores}
            defaultValue={receivable?.debtor_name ?? ""}
            className={campoCls}
          />
        </div>
        <div>
          <label className={etiquetaCls}>{editar ? "Restante" : "Monto"}</label>
        <CampoMonto
          name="amount"
          placeholder={editar ? "Restante (MXN)" : "Monto (MXN)"}
          value={monto}
          onValueChange={setMonto}
          className={campoCls}
        />
        </div>
        <div className="col-span-2">
          <label className={etiquetaCls}>Concepto</label>
          <input
            name="concept"
            required
            defaultValue={receivable?.concept ?? ""}
            placeholder="Concepto"
            autoComplete="off"
            className={campoCls}
          />
        </div>
        <div>
          <label className={etiquetaCls}>Movimiento</label>
          <select
            name="receivable_type"
            defaultValue={receivable?.receivable_type ?? "liquid"}
            className={campoCls}
          >
            {Object.entries(RECEIVABLE_TYPE_LABEL).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={etiquetaCls}>{plan === "msi" ? "Primer pago" : "Fecha de pago"}</label>
          <input
            name="due_date"
            type="date"
            defaultValue={receivable?.due_date ?? ""}
            className={campoCls}
          />
        </div>
        <PlanCobro
          montoTotal={Number(monto) || null}
          defaultPlan={plan}
          defaultMeses={receivable?.installments_total ?? 3}
          onPlanChange={setPlan}
        />
        {plan === "msi" && (
          <p className="col-span-2 -mt-1 text-micro text-muted">
            Se esperará una parcialidad cada mes a partir de esa fecha, hasta
            completarlas o marcarlas como pagadas.
          </p>
        )}
      </div>
      {state.errors.length > 0 && (
        <ul className="mt-3 text-xs text-danger">
          {state.errors.map((e) => (
            <li key={e}>• {e}</li>
          ))}
        </ul>
      )}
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
