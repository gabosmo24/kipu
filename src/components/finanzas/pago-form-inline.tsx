"use client";

import { useActionState, useEffect } from "react";
import { payAction, type PayState } from "@/app/finanzas/pagos/actions";
import { mxn, todayMx } from "@/lib/finanzas/dominio";
import CampoMonto from "@/components/ui/campo-monto";
import Campo, { campoClsSm } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { avisar } from "@/components/ui/avisar";

const initial: PayState = { ok: false, errors: [] };

export type Source = { id: string; name: string; balance: number };

/**
 * El formulario de pago, sin el botón que lo abre.
 *
 * Vive aparte porque quien manda si está abierto ya no es siempre el botón: en
 * la agenda lo decide la fila entera, para poder tocar cualquier parte de ella.
 */
export default function PagoFormInline({
  targetId,
  defaultAmount,
  sources,
  msi,
  onCerrar,
}: {
  targetId: string;
  defaultAmount: number;
  sources: Source[];
  /** MSI activos de esta tarjeta, para avanzarlos al pagar. */
  msi?: { planes: number; mensual: number };
  onCerrar: () => void;
}) {
  const [state, formAction, pending] = useActionState(payAction, initial);

  // Cerrar cuando el pago termina bien. Reacción a una Server Action async:
  // caso legítimo de efecto, keyeado por identidad de `state` para que volver a
  // abrirlo después no se cierre solo.
  useEffect(() => {
    if (state.ok) {
      onCerrar();
      avisar.exito("Pago registrado");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <form action={formAction} className="mt-2 w-full rounded-app border border-line bg-surface-2 p-3">
      <input type="hidden" name="target_id" value={targetId} />
      <div className="grid grid-cols-2 gap-2">
        <Campo label="Cuenta de origen" className="col-span-2" error={state.campos?.source_id}>
          <select
            name="source_id"
            required
            key={`origen-${state.intento ?? 0}`}
            defaultValue={state.valores?.source_id ?? sources[0]?.id ?? ""}
            className={campoClsSm}
          >
            <option value="" disabled>
              Pagar desde…
            </option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {mxn(s.balance)}
              </option>
            ))}
          </select>
        </Campo>
        <Campo label="Cantidad" error={state.campos?.amount}>
          <CampoMonto
            name="amount"
            defaultValue={defaultAmount > 0 ? defaultAmount.toFixed(2) : ""}
            className={campoClsSm}
          />
        </Campo>
        <Campo label="Fecha de pago">
          <input name="date" type="date" defaultValue={todayMx()} className={campoClsSm} />
        </Campo>
        {msi && msi.planes > 0 && (
          <p className="col-span-2 rounded-app border border-line bg-surface px-2.5 py-2 text-micro leading-snug text-muted">
            Esta tarjeta trae {msi.planes} compra{msi.planes === 1 ? "" : "s"} a meses (
            {mxn(msi.mensual)} este mes), ya incluidas en lo que debes. Si pagas el total
            requerido, esas mensualidades se marcan solas.
          </p>
        )}
      </div>
      <MensajeError errores={state.errors} />
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" onClick={onCerrar} className={clasesBoton("texto", "accent", "sm")}>
          Cancelar
        </button>
        <button type="submit" disabled={pending} className={clasesBoton("primario", "accent", "sm")}>
          {pending ? "Pagando…" : "Confirmar pago"}
        </button>
      </div>
    </form>
  );
}
