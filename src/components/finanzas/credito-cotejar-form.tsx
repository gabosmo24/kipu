"use client";

import { useActionState, useState } from "react";
import { cotejarCreditoAction, type CreditoState } from "@/app/finanzas/creditos/actions";
import { mxn, todayMx } from "@/lib/finanzas/dominio";
import { useModalClose } from "@/components/ui/modal";
import CampoMonto from "@/components/ui/campo-monto";
import Campo, { campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const inicial: CreditoState = { ok: false, errors: [] };

/**
 * Cotejo con el banco: el saldo real manda sobre lo que Kipu calculaba, y la
 * diferencia queda guardada para ver cuánto se está desviando la estimación.
 */
export default function CreditoCotejarForm({
  accountId,
  estimado,
  pagosHechos,
  modo = "credito",
}: {
  accountId: string;
  estimado: number;
  pagosHechos: number | null;
  modo?: "credito" | "prestamo";
}) {
  const esPrestamoModo = modo === "prestamo";
  const cerrarModal = useModalClose();
  const [state, formAction, pending] = useActionState(cotejarCreditoAction, inicial);
  const [saldo, setSaldo] = useState("");

  useAlGuardar(state, () => {
    cerrarModal();
    avisar.exito("Saldo cotejado con el banco");
  });

  const nuevo = Number(saldo);
  const dif = saldo.trim() !== "" && Number.isFinite(nuevo) ? nuevo - estimado : null;

  return (
    <form action={formAction}>
      <input type="hidden" name="account_id" value={accountId} />

      <p className="mb-3 rounded-app border border-line bg-surface-2 px-3 py-2 text-xs leading-snug text-muted">
        Kipu calcula hoy <span className="font-mono text-text">{mxn(estimado)}</span>.{" "}
        {esPrestamoModo
          ? "Captura el saldo real que traes con esa persona: ese monto se vuelve el bueno y queda registrado el ajuste."
          : "Captura lo que dice tu app bancaria: ese monto se vuelve el saldo bueno y queda registrado el ajuste."}
      </p>

      <div className="grid grid-cols-2 gap-3">
        <Campo label={esPrestamoModo ? "Saldo real" : "Saldo según el banco"}>
          <CampoMonto
            name="balance"
            value={saldo}
            onValueChange={setSaldo}
            required
            className={campoCls}
          />
        </Campo>
        <Campo label="Fecha del corte">
          <input name="as_of" type="date" defaultValue={todayMx()} className={campoCls} />
        </Campo>
        {!esPrestamoModo && (
          <Campo label="Pagos hechos (opcional)">
            <input
              name="payments_made"
              type="number"
              min="0"
              max="600"
              defaultValue={pagosHechos ?? ""}
              className={campoCls}
            />
          </Campo>
        )}
        <Campo label="Nota (opcional)">
          <input name="nota" placeholder="Ej. estado de cuenta de julio" className={campoCls} autoComplete="off" />
        </Campo>
      </div>

      {dif !== null && dif !== 0 && (
        <p className="mt-3 text-xs text-muted">
          Diferencia contra lo estimado:{" "}
          <span className={`font-mono ${dif > 0 ? "text-danger" : "text-success"}`}>
            {dif > 0 ? "+" : "−"}
            {mxn(Math.abs(dif))}
          </span>
          {dif > 0 ? " (debes más de lo que Kipu calculaba)" : " (debes menos)"}
        </p>
      )}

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
          {pending ? "Ajustando…" : "Guardar corte"}
        </button>
      </div>
    </form>
  );
}
