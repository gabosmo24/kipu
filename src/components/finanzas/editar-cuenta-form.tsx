"use client";

import { useActionState, useEffect, useTransition } from "react";
import { Archive, Users } from "lucide-react";
import {
  updateAccountAction,
  archiveAccountAction,
  type CuentaState,
} from "@/app/finanzas/actions";
import {
  MONEDAS,
  CREDIT_TYPES,
  esCredito,
  esPrestamo,
  esDeuda,
  esBien,
} from "@/lib/finanzas/dominio";
import type { FinancialAccount } from "@/lib/finanzas/types";
import { useModalClose } from "@/components/ui/modal";
import { useConfirm } from "@/components/ui/confirm";
import FrenteSelect, { type Frente } from "./frente-select";
import CampoMonto from "@/components/ui/campo-monto";
import { campoCls, etiquetaCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { avisar } from "@/components/ui/avisar";

const initial: CuentaState = { ok: false, errors: [] };
export default function EditarCuentaForm({
  account,
  frentes = [],
  creditos = [],
  onDone,
}: {
  account: FinancialAccount;
  frentes?: Frente[];
  /** Créditos, para ligar un bien al que lo financia. */
  creditos?: Array<{ id: string; name: string }>;
  onDone?: () => void;
}) {
  const [state, formAction, pending] = useActionState(updateAccountAction, initial);
  const [archivando, archivar] = useTransition();
  const confirmar = useConfirm();
  const cerrarModal = useModalClose();

  useEffect(() => {
    if (state.ok) {
      avisar.exito("Cuenta actualizada");
      onDone?.();
      cerrarModal();
    }
  }, [state, onDone, cerrarModal]);

  const esTarjeta = account.kind === "credit_card";
  const esCred = esCredito(account.kind);
  const deuda = esDeuda(account.kind);

  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={account.id} />
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className={etiquetaCls}>Nombre</label>
          <input name="name" required defaultValue={account.name} className={campoCls} />
        </div>
        <div>
          <label className={etiquetaCls}>Institución</label>
          <input name="institution" defaultValue={account.institution ?? ""} className={campoCls} />
        </div>
        <div>
          <label className={etiquetaCls}>Divisa</label>
          <select name="currency" defaultValue={account.currency} className={campoCls}>
            {MONEDAS.map((m) => (
              <option key={m.code} value={m.code}>
                {m.code}
              </option>
            ))}
          </select>
        </div>
        {esCred ? (
          <div>
            <label className={etiquetaCls}>Tipo de crédito</label>
            <select
              name="credit_type"
              defaultValue={account.credit_type ?? "personal"}
              className={campoCls}
            >
              {CREDIT_TYPES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <FrenteSelect frentes={frentes} defaultValue={account.entity} />
        )}
        <div>
          <label className={etiquetaCls}>Últimos 4 dígitos (opcional)</label>
          <input name="account_mask" defaultValue={account.account_mask ?? ""} maxLength={4} className={campoCls} />
        </div>

        {esTarjeta && (
          <>
            <div className="col-span-2">
              <label className={etiquetaCls}>Línea de crédito</label>
              <CampoMonto
                name="credit_limit"
                defaultValue={account.credit_limit != null ? account.credit_limit.toFixed(2) : ""}
                className={campoCls}
              />
            </div>
            <div>
              <label className={etiquetaCls}>Día de corte</label>
              <input name="cut_day" type="number" min="1" max="31" defaultValue={account.cut_day ?? ""} className={campoCls} />
            </div>
            <div>
              <label className={etiquetaCls}>Día de pago</label>
              <input name="due_day" type="number" min="1" max="31" defaultValue={account.due_day ?? ""} className={campoCls} />
            </div>
          </>
        )}

        {(esCred || esPrestamo(account.kind)) && (
          <div className="col-span-2">
            <label className={etiquetaCls}>Día de pago</label>
            <input name="due_day" type="number" min="1" max="31" defaultValue={account.due_day ?? ""} className={campoCls} />
          </div>
        )}
        {esBien(account.kind) && (
          <div className="col-span-2">
            <label className={etiquetaCls}>Crédito que lo financia</label>
            <select
              name="bien_credito_id"
              defaultValue={account.bien_credito_id ?? ""}
              className={campoCls}
            >
              <option value="">Sin crédito</option>
              {creditos.map((cr) => (
                <option key={cr.id} value={cr.id}>
                  {cr.name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-micro leading-snug text-muted">
              El valor del bien se actualiza en “Actualizar saldos”.
            </p>
          </div>
        )}
        {esCred && (
          <p className="col-span-2 rounded-app border border-line bg-surface-2 px-3 py-2 text-micro leading-snug text-muted">
            La tasa, el plazo, la mensualidad y los seguros se editan en “Datos del crédito”,
            desde la ficha del crédito.
          </p>
        )}

        {deuda && (
          <>
            <div>
              <label className={etiquetaCls}>Próximo vencimiento</label>
              <input name="next_due_date" type="date" defaultValue={account.next_due_date ?? ""} className={campoCls} />
            </div>
            <div>
              <label className={etiquetaCls}>Monto a pagar</label>
              <CampoMonto
                name="next_due_amount"
                defaultValue={account.next_due_amount != null ? account.next_due_amount.toFixed(2) : ""}
                className={campoCls}
              />
            </div>

            <div className="col-span-2 rounded-app border border-line p-3">
              <label className={`${etiquetaCls} flex items-center gap-1.5`}>
                <Users size={13} className="text-accent" /> Deuda espejo
              </label>
              <input
                name="mirror_holder"
                defaultValue={account.mirror_holder ?? ""}
                placeholder="¿Quién paga realmente esta deuda?"
                className={campoCls}
              />
              <p className="mt-1 text-micro text-muted">
                Déjalo vacío si la pagas tú. Si la paga alguien más (le prestaste la tarjeta,
                sacaste el crédito para esa persona), escribe su nombre y la deuda dejará de
                restar de tu patrimonio.
              </p>
            </div>
          </>
        )}
      </div>

      <MensajeError errores={state.errors} />
      {/* Archivar vive aquí y no en la tarjeta: allá eran cuatro botones en el
          encabezado y en pantalla angosta no quedaba ancho para el nombre. Y
          archivar no es una acción de un vistazo —quita la cuenta de todas tus
          finanzas—, así que se lleva bien con estar un paso adentro. */}
      <div className="mt-4 flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={archivando}
          onClick={() =>
            confirmar({
              mensaje: `¿Archivar la cuenta "${account.name}"? Dejará de mostrarse en tus finanzas.`,
              peligro: true,
              confirmLabel: "Archivar",
              onConfirm: () =>
                archivar(async () => {
                  await archiveAccountAction(account.id);
                  onDone?.();
                  cerrarModal();
                }),
            })
          }
          className={`mr-auto ${clasesBoton("contorno", "danger")}`}
        >
          <Archive size={15} /> {archivando ? "Archivando…" : "Archivar"}
        </button>
        <button
          type="submit"
          disabled={pending}
          className={clasesBoton()}
        >
          {pending ? "Guardando…" : "Guardar cambios"}
        </button>
      </div>
    </form>
  );
}
