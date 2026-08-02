"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useEffect, useRef } from "react";
import { transferAction, type TransferState } from "@/app/finanzas/actions";
import { todayMx, esActivo } from "@/lib/finanzas/dominio";
import type { FinancialAccount } from "@/lib/finanzas/types";
import CampoMonto from "@/components/ui/campo-monto";
import Campo, { campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import PieFormulario from "@/components/ui/pie-formulario";
import { avisar } from "@/components/ui/avisar";

const initial: TransferState = { ok: false, errors: [] };

export default function TraspasoForm({
  accounts,
  onDone,
}: {
  accounts: FinancialAccount[];
  onDone?: () => void;
}) {
  const [state, formAction, pending] = useActionState(transferAction, initial);
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      avisar.exito("Traspaso registrado");
      formRef.current?.reset();
      onDone?.();
      cerrarModal();
    }
  }, [state, onDone, cerrarModal]);

  const propias = accounts.filter((a) => esActivo(a.kind));

  return (
    <form ref={formRef} action={formAction}>
      <div className="grid grid-cols-1 gap-2">
        <Campo label="Cuenta origen">
          <select name="from_account_id" required defaultValue="" className={campoCls}>
            <option value="" disabled>
              Desde…
            </option>
            {propias.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Campo>
        <Campo label="Cuenta destino">
          <select name="to_account_id" required defaultValue="" className={campoCls}>
            <option value="" disabled>
              Hacia…
            </option>
            {propias.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Campo>
        <div className="grid grid-cols-2 gap-2">
          <Campo label="Monto">
            <CampoMonto name="amount" className={campoCls} />
          </Campo>
          <Campo label="Fecha">
            <input name="event_date" type="date" defaultValue={todayMx()} className={campoCls} />
          </Campo>
        </div>
      </div>
      <MensajeError errores={state.errors} />
      <PieFormulario enviar="Traspasar" enviando="Traspasando…" pending={pending} />
    </form>
  );
}
