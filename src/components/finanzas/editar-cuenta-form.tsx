"use client";

import { useActionState, useTransition } from "react";
import { Archive } from "lucide-react";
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
import Campo, { campoCls } from "@/components/ui/campo";
import CampoNumero from "@/components/ui/campo-numero";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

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

  useAlGuardar(state, () => {
    avisar.exito("Cuenta actualizada");
    onDone?.();
    cerrarModal();
  });

  const esTarjeta = account.kind === "credit_card";
  const esCred = esCredito(account.kind);
  const deuda = esDeuda(account.kind);

  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={account.id} />
      {/* `key` por intento: React 19 resetea el formulario al terminar la
          acción, así que sin remontar los campos con los valores devueltos
          un error de validación borraría todo lo tecleado. */}
      <div className="grid grid-cols-2 gap-3" key={state.intento ?? 0}>
        <Campo label="Nombre" className="col-span-2" error={state.campos?.name}>
          <input
            maxLength={60} name="name" required defaultValue={state.valores?.name ?? account.name} className={campoCls} />
        </Campo>
        <Campo label="Institución">
          <input
            maxLength={40} name="institution" defaultValue={state.valores?.institution ?? account.institution ?? ""} className={campoCls} />
        </Campo>
        <Campo label="Divisa">
          <select name="currency" defaultValue={account.currency} className={campoCls}>
            {MONEDAS.map((m) => (
              <option key={m.code} value={m.code}>
                {m.code}
              </option>
            ))}
          </select>
        </Campo>
        {esCred ? (
          <Campo label="Tipo de crédito">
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
          </Campo>
        ) : (
          <FrenteSelect frentes={frentes} defaultValue={account.entity} />
        )}
        <Campo label="Últimos 4 dígitos (opcional)" error={state.campos?.account_mask}>
          <CampoNumero
            name="account_mask"
            defaultValue={state.valores?.account_mask ?? account.account_mask ?? ""}
            maxLength={4}
            className={campoCls}
          />
        </Campo>

        {esTarjeta && (
          <>
            <Campo label="Línea de crédito" className="col-span-2">
              <CampoMonto
                name="credit_limit"
                defaultValue={account.credit_limit != null ? account.credit_limit.toFixed(2) : ""}
                className={campoCls}
              />
            </Campo>
            <Campo label="Día de corte" error={state.campos?.cut_day}>
              <CampoNumero name="cut_day" defaultValue={state.valores?.cut_day ?? account.cut_day ?? ""} className={campoCls} />
            </Campo>
            <Campo label="Día de pago" error={state.campos?.due_day}>
              <CampoNumero name="due_day" defaultValue={state.valores?.due_day ?? account.due_day ?? ""} className={campoCls} />
            </Campo>
          </>
        )}

        {(esCred || esPrestamo(account.kind)) && (
          <Campo label="Día de pago" className="col-span-2" error={state.campos?.due_day}>
            <CampoNumero name="due_day" defaultValue={state.valores?.due_day ?? account.due_day ?? ""} className={campoCls} />
          </Campo>
        )}
        {esBien(account.kind) && (
          <Campo label="Crédito que lo financia" className="col-span-2">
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
          </Campo>
        )}
        {esCred && (
          <p className="col-span-2 rounded-app border border-line bg-surface-2 px-3 py-2 text-micro leading-snug text-muted">
            La tasa, el plazo, la mensualidad y los seguros se editan en “Datos del crédito”,
            desde la ficha del crédito.
          </p>
        )}

        {deuda && (
          <>
            <Campo label="Próximo vencimiento">
              <input name="next_due_date" type="date" defaultValue={account.next_due_date ?? ""} className={campoCls} />
            </Campo>
            <Campo label="Monto a pagar">
              <CampoMonto
                name="next_due_amount"
                defaultValue={account.next_due_amount != null ? account.next_due_amount.toFixed(2) : ""}
                className={campoCls}
              />
            </Campo>

            {/* Ojo, esto NO es el "Adeudo" de Por cobrar: allá tú pagaste algo
                de alguien más, y aquí es al revés —la deuda es tuya pero la
                paga otra persona—. Por eso conserva su nombre. */}
            <div className="col-span-2 rounded-app border border-line p-3">
              <Campo
                label="Deuda espejo"
                ayuda="Déjalo vacío si la pagas tú. Si la paga alguien más (le prestaste la tarjeta, sacaste el crédito para esa persona), escribe su nombre y la deuda dejará de restar de tu patrimonio."
              >
                <input
                  name="mirror_holder"
                  maxLength={60}
                  defaultValue={account.mirror_holder ?? ""}
                  placeholder="¿Quién paga realmente esta deuda?"
                  className={campoCls}
                />
              </Campo>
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
