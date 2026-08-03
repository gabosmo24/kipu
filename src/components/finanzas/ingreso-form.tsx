"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useRef } from "react";
import { saveIncomeAction, type IngresoState } from "@/app/finanzas/ingresos/actions";
import { INCOME_TYPE_LABEL } from "@/lib/finanzas/dominio";
import CampoMonto from "@/components/ui/campo-monto";
import { campoCls, etiquetaCls } from "@/components/ui/campo";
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
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className={etiquetaCls}>Nombre</label>
          <input
            maxLength={60} name="name" required placeholder="Ej. Nómina, Consultoría…" autoComplete="off" className={campoCls} />
        </div>
        <div>
          <label className={etiquetaCls}>Monto mensual</label>
          <CampoMonto name="amount_monthly" className={campoCls} />
        </div>
        <div>
          <label className={etiquetaCls}>Tipo</label>
          <select name="income_type" defaultValue="fixed" className={campoCls}>
            {Object.entries(INCOME_TYPE_LABEL).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label className={etiquetaCls}>Quién te paga (opcional)</label>
          <input name="source" placeholder="Ej. GFC" autoComplete="off" className={campoCls} />
        </div>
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
          {pending ? "Guardando…" : "Agregar ingreso"}
        </button>
      </div>
    </form>
  );
}
