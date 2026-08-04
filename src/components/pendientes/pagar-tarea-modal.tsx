"use client";

import { useActionState } from "react";
import { Wallet, CreditCard } from "lucide-react";
import { pagarTareaAction, type PagoTareaState } from "@/app/pendientes/actions";
import { todayMx, money, KIND_LABEL, esActivo } from "@/lib/finanzas/dominio";
import Modal from "@/components/ui/modal";
import CampoMonto from "@/components/ui/campo-monto";
import Campo, { campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const initial: PagoTareaState = { ok: false, errors: [] };
export type CuentaPago = { id: string; name: string; kind: string; currency: string; balance: number };

// Pregunta de qué cuenta o tarjeta salió el pago y lo registra en Finanzas.
export default function PagarTareaModal({
  open,
  onClose,
  tareaId,
  titulo,
  monto,
  cuentas,
}: {
  open: boolean;
  onClose: () => void;
  tareaId: number;
  titulo: string;
  monto: number | null;
  cuentas: CuentaPago[];
}) {
  const [state, formAction, pending] = useActionState(pagarTareaAction, initial);

  useAlGuardar(state, () => {
    onClose();
    avisar.exito("Pago registrado");
  });

  const debito = cuentas.filter((c) => esActivo(c.kind));
  const tarjetas = cuentas.filter((c) => c.kind === "credit_card");

  return (
    <Modal open={open} onClose={onClose} title="Registrar pago">
      <form action={formAction}>
        <input type="hidden" name="id" value={tareaId} />
        <p className="mb-3 text-sm text-muted">
          <span className="font-medium text-text">{titulo}</span> — ¿de dónde salió?
        </p>

        {/* `key` por intento: React 19 resetea el formulario al terminar la
            acción, también en error. */}
        <div className="space-y-3" key={state.intento ?? 0}>
          <Campo label="Cuenta o tarjeta" error={state.campos?.account_id}>
            <select
              name="account_id"
              required
              defaultValue={state.valores?.account_id ?? ""}
              className={campoCls}
            >
              <option value="" disabled>
                Elige…
              </option>
              {debito.length > 0 && (
                <optgroup label="Cuentas">
                  {debito.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {money(c.balance, c.currency)}
                    </option>
                  ))}
                </optgroup>
              )}
              {tarjetas.length > 0 && (
                <optgroup label="Tarjetas de crédito">
                  {tarjetas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({KIND_LABEL[c.kind]})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <p className="mt-1 flex items-center gap-1 text-micro text-muted">
              <Wallet size={11} /> De una cuenta baja el saldo ·{" "}
              <CreditCard size={11} /> con tarjeta sube la deuda
            </p>
          </Campo>

          <div className="grid grid-cols-2 gap-3">
            <Campo label="Monto" error={state.campos?.monto}>
              <CampoMonto
                name="monto"
                required
                defaultValue={
                  state.valores?.monto ?? (monto != null ? monto.toFixed(2) : "")
                }
                className={campoCls}
              />
            </Campo>
            <Campo label="Fecha" error={state.campos?.fecha}>
              <input
                name="fecha"
                type="date"
                defaultValue={state.valores?.fecha ?? todayMx()}
                className={campoCls}
              />
            </Campo>
          </div>
        </div>

        <MensajeError errores={state.errors} />

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-app px-3 py-2 text-sm text-muted hover:bg-surface-2">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={pending}
            className={clasesBoton()}
          >
            {pending ? "Registrando…" : "Registrar pago"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
