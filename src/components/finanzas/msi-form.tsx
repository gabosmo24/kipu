"use client";

import { useActionState, useEffect, useRef } from "react";
import { saveMsiPlanAction, type MsiState } from "@/app/finanzas/cuenta/actions";
import { useModalClose } from "@/components/ui/modal";
import CampoMonto from "@/components/ui/campo-monto";
import Campo, { campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import PieFormulario from "@/components/ui/pie-formulario";
import { avisar } from "@/components/ui/avisar";

const initial: MsiState = { ok: false, errors: [] };

export type TarjetaOpcion = { id: string; name: string; institution: string | null };

export default function MsiForm({
  accountId,
  tarjetas,
  onDone,
}: {
  /** Fijo cuando se crea desde el detalle de una tarjeta. */
  accountId?: string;
  /** Lista para elegir en qué tarjeta se carga (desde la página de MSI). */
  tarjetas?: TarjetaOpcion[];
  onDone?: () => void;
}) {
  const [state, formAction, pending] = useActionState(saveMsiPlanAction, initial);
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      avisar.exito("Compra a meses registrada");
      formRef.current?.reset();
      onDone?.();
      cerrarModal();
    }
  }, [state, onDone, cerrarModal]);

  return (
    <form ref={formRef} action={formAction}>
      {accountId && <input type="hidden" name="account_id" value={accountId} />}
      <div className="grid grid-cols-2 gap-3">
        {!accountId && (
          <Campo
            label="Tarjeta donde se carga"
            ayuda="La mensualidad se sumará al pago de esa tarjeta cada mes."
            className="col-span-2"
          >
            <select name="account_id" required defaultValue="" className={campoCls}>
              <option value="" disabled>
                Elige la tarjeta…
              </option>
              {(tarjetas ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.institution ? ` · ${t.institution}` : ""}
                </option>
              ))}
            </select>
          </Campo>
        )}
        <Campo label="Concepto" className="col-span-2">
          <input name="plan_name" required placeholder="Ej. iPhone 15" autoComplete="off" className={campoCls} />
        </Campo>
        <Campo label="Total (MXN)">
          <CampoMonto name="amount" className={campoCls} />
        </Campo>
        <Campo label="Plazo (meses)">
          <input name="installments_total" type="number" min="1" className={campoCls} />
        </Campo>
      </div>
      <MensajeError errores={state.errors} />
      <PieFormulario enviar="Registrar MSI" pending={pending} />
    </form>
  );
}
