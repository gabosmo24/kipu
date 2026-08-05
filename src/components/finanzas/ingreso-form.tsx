"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useRef } from "react";
import { saveIncomeAction, type IngresoState } from "@/app/finanzas/ingresos/actions";
import { INCOME_TYPE_LABEL } from "@/lib/finanzas/dominio";
import CampoMonto from "@/components/ui/campo-monto";
import Campo, { campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const initial: IngresoState = { ok: false, errors: [] };
export default function IngresoForm({ onDone }: { onDone?: () => void }) {
  const [state, formAction, pending] = useActionState(saveIncomeAction, initial);
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);

  useAlGuardar(state, () => {
    avisar.exito("Ingreso registrado");
    formRef.current?.reset();
    onDone?.();
    cerrarModal();
  });

  return (
    <form ref={formRef} action={formAction}>
      {/* `key` por intento: React 19 resetea el formulario al terminar la
          acción, también en error. */}
      <div className="grid grid-cols-2 gap-3" key={state.intento ?? 0}>
        <Campo label="Nombre" className="col-span-2" error={state.campos?.name}>
          <input
            maxLength={60}
            name="name"
            required
            defaultValue={state.valores?.name ?? ""}
            placeholder="Ej. Nómina, Consultoría…"
            autoComplete="off"
            className={campoCls}
          />
        </Campo>
        <Campo label="Monto mensual">
          <CampoMonto
            name="amount_monthly"
            defaultValue={state.valores?.amount_monthly ?? ""}
            className={campoCls}
          />
        </Campo>
        <Campo label="Tipo">
          <select
            name="income_type"
            defaultValue={state.valores?.income_type ?? "fixed"}
            className={campoCls}
          >
            {Object.entries(INCOME_TYPE_LABEL).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </Campo>
        <Campo label="Quién te paga (opcional)" className="col-span-2">
          <input
            name="source"
            defaultValue={state.valores?.source ?? ""}
            placeholder="Ej. GFC"
            autoComplete="off"
            className={campoCls}
          />
        </Campo>
      </div>

      {/* Aquí abajo ya solo cae lo que no es de ningún campo. */}
      <MensajeError errores={state.errors} />

      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className={clasesBoton()}
        >
          {pending ? "Guardando…" : "Agregar ingreso"}
        </button>
      </div>
    </form>
  );
}
