"use client";

import { useActionState, useState, useTransition } from "react";
import { Merge, Pencil, Trash2 } from "lucide-react";
import { mxn } from "@/lib/finanzas/dominio";
import type { InstallmentPlan } from "@/lib/finanzas/types";
import {
  updateMsiPlanAction,
  desparcializarMsiAction,
  deleteMsiPlanAction,
  type MsiEditState,
} from "@/app/finanzas/cuenta/actions";
import Modal, { useModalClose } from "@/components/ui/modal";
import { useConfirm } from "@/components/ui/confirm";
import type { TarjetaOpcion } from "./msi-form";
import CampoMonto from "@/components/ui/campo-monto";
import Campo, { campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const initial: MsiEditState = { ok: false, errors: [] };
function Form({
  plan,
  tarjetas,
  onDone,
}: {
  plan: InstallmentPlan;
  tarjetas: TarjetaOpcion[];
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState(updateMsiPlanAction, initial);
  const [otro, startTransition] = useTransition();
  const [total, setTotal] = useState(plan.total_balance.toFixed(2));
  const [plazo, setPlazo] = useState(String(plan.installments_total));
  const [pagadas, setPagadas] = useState(String(plan.installments_paid));
  const cerrarModal = useModalClose();
  const confirmar = useConfirm();

  useAlGuardar(state, () => {
    avisar.exito("Compra a meses actualizada");
    onDone();
    cerrarModal();
  });

  const nPlazo = Math.max(1, Number(plazo) || 1);
  const nPagadas = Math.min(Math.max(0, Number(pagadas) || 0), nPlazo);
  const mensual = (Number(total) || 0) / nPlazo;
  const restante = (nPlazo - nPagadas) * mensual;
  const yaUnico = plan.installments_total - plan.installments_paid <= 1;

  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={plan.id} />
      <div className="grid grid-cols-2 gap-3">
        <Campo label="Concepto" className="col-span-2" error={state.campos?.plan_name}>
          <input
            name="plan_name"
            required
            key={state.intento ?? 0}
            defaultValue={state.valores?.plan_name ?? plan.plan_name}
            className={campoCls}
          />
        </Campo>
        <Campo label="Tarjeta donde se carga" className="col-span-2">
          <select
            name="account_id"
            key={`cuenta-${state.intento ?? 0}`}
            defaultValue={state.valores?.account_id ?? plan.account_id ?? ""}
            className={campoCls}
          >
            <option value="">Sin tarjeta</option>
            {tarjetas.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.institution ? ` · ${t.institution}` : ""}
              </option>
            ))}
          </select>
        </Campo>
        {/* Estos tres van controlados porque alimentan el resumen de abajo
            —"quedaría en X al mes"—, así que el reseteo de React 19 no se los
            lleva: para un `<input>` React sí sincroniza el atributo. */}
        <Campo label="Total de la compra" error={state.campos?.amount}>
          <CampoMonto
            name="amount"
            value={total}
            onValueChange={setTotal}
            className={campoCls}
          />
        </Campo>
        <Campo label="Plazo (meses)" error={state.campos?.installments_total}>
          <input
            name="installments_total"
            type="number"
            min="1"
            max="60"
            value={plazo}
            onChange={(e) => setPlazo(e.target.value)}
            className={campoCls}
          />
        </Campo>
        <Campo
          label="Mensualidades ya pagadas"
          className="col-span-2"
          error={state.campos?.installments_paid}
        >
          <input
            name="installments_paid"
            type="number"
            min="0"
            max={nPlazo}
            value={pagadas}
            onChange={(e) => setPagadas(e.target.value)}
            className={campoCls}
          />
          <p className="mt-1 text-micro text-muted">
            Para capturar una compra que ya venías pagando (ej. vas en el mes 3 de 6).
          </p>
        </Campo>
      </div>

      <p className="mt-3 rounded-app border border-line bg-surface-2 px-3 py-2 text-micro text-muted">
        Quedaría en <span className="font-mono text-text">{mxn(mensual)}</span> al mes ·{" "}
        {nPagadas}/{nPlazo} pagadas ·{" "}
        <span className="font-mono text-danger">{mxn(restante)}</span> por pagar.
      </p>

      <MensajeError errores={state.errors} />

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={otro || yaUnico}
          onClick={() =>
            confirmar({
              titulo: "Desparcializar",
              mensaje: `Se junta lo que resta (${mxn(restante)}) en un solo pago pendiente, en vez de seguir mes a mes. ¿Continuar?`,
              confirmLabel: "Desparcializar",
              onConfirm: () =>
                startTransition(async () => {
                  await desparcializarMsiAction(plan.id);
                  onDone();
                  cerrarModal();
                }),
            })
          }
          className={clasesBoton("contorno", "accent", "sm")}
        >
          <Merge size={13} /> Desparcializar
        </button>
        <button
          type="button"
          disabled={otro}
          onClick={() =>
            confirmar({
              mensaje: `¿Borrar la compra a meses "${plan.plan_name}"?`,
              peligro: true,
              confirmLabel: "Borrar",
              onConfirm: () =>
                startTransition(async () => {
                  await deleteMsiPlanAction(plan.id);
                  onDone();
                  cerrarModal();
                }),
            })
          }
          className="inline-flex items-center gap-1.5 rounded-app px-2.5 py-1.5 text-xs text-muted transition-colors hover:text-danger"
        >
          <Trash2 size={13} /> Borrar
        </button>
        <button
          type="submit"
          disabled={pending}
          className={`${clasesBoton()} ml-auto`}
        >
          {pending ? "Guardando…" : "Guardar cambios"}
        </button>
      </div>
    </form>
  );
}

/** Lápiz + pop-up para editar una compra a meses. */
export default function MsiEditar({
  plan,
  tarjetas = [],
}: {
  plan: InstallmentPlan;
  tarjetas?: TarjetaOpcion[];
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="area-toque shrink-0 text-muted transition-colors hover:text-accent"
        aria-label={`Editar ${plan.plan_name}`}
      >
        <Pencil size={15} />
      </button>
      <Modal
        open={abierto}
        onClose={() => setAbierto(false)}
        title={`Editar ${plan.plan_name}`}
        icon="editar"
        wide
      >
        <Form plan={plan} tarjetas={tarjetas} onDone={() => setAbierto(false)} />
      </Modal>
    </>
  );
}
