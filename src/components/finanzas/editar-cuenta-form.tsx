"use client";

import { useActionState, useEffect } from "react";
import { Users } from "lucide-react";
import { updateAccountAction, type CuentaState } from "@/app/finanzas/actions";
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
import FrenteSelect, { type Frente } from "./frente-select";
import CampoMonto from "@/components/ui/campo-monto";

const initial: CuentaState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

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
  const cerrarModal = useModalClose();

  useEffect(() => {
    if (state.ok) {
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
          <label className={labelCls}>Nombre</label>
          <input name="name" required defaultValue={account.name} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Institución</label>
          <input name="institution" defaultValue={account.institution ?? ""} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Divisa</label>
          <select name="currency" defaultValue={account.currency} className={inputCls}>
            {MONEDAS.map((m) => (
              <option key={m.code} value={m.code}>
                {m.code}
              </option>
            ))}
          </select>
        </div>
        {esCred ? (
          <div>
            <label className={labelCls}>Tipo de crédito</label>
            <select
              name="credit_type"
              defaultValue={account.credit_type ?? "personal"}
              className={inputCls}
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
          <label className={labelCls}>Últimos 4 dígitos (opcional)</label>
          <input name="account_mask" defaultValue={account.account_mask ?? ""} maxLength={4} className={inputCls} />
        </div>

        {esTarjeta && (
          <>
            <div className="col-span-2">
              <label className={labelCls}>Línea de crédito</label>
              <CampoMonto
                name="credit_limit"
                defaultValue={account.credit_limit != null ? account.credit_limit.toFixed(2) : ""}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Día de corte</label>
              <input name="cut_day" type="number" min="1" max="31" defaultValue={account.cut_day ?? ""} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Día de pago</label>
              <input name="due_day" type="number" min="1" max="31" defaultValue={account.due_day ?? ""} className={inputCls} />
            </div>
          </>
        )}

        {(esCred || esPrestamo(account.kind)) && (
          <div className="col-span-2">
            <label className={labelCls}>Día de pago</label>
            <input name="due_day" type="number" min="1" max="31" defaultValue={account.due_day ?? ""} className={inputCls} />
          </div>
        )}
        {esBien(account.kind) && (
          <div className="col-span-2">
            <label className={labelCls}>Crédito que lo financia</label>
            <select
              name="bien_credito_id"
              defaultValue={account.bien_credito_id ?? ""}
              className={inputCls}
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
              <label className={labelCls}>Próximo vencimiento</label>
              <input name="next_due_date" type="date" defaultValue={account.next_due_date ?? ""} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Monto a pagar</label>
              <CampoMonto
                name="next_due_amount"
                defaultValue={account.next_due_amount != null ? account.next_due_amount.toFixed(2) : ""}
                className={inputCls}
              />
            </div>

            <div className="col-span-2 rounded-app border border-line p-3">
              <label className={`${labelCls} flex items-center gap-1.5`}>
                <Users size={13} className="text-accent" /> Deuda espejo
              </label>
              <input
                name="mirror_holder"
                defaultValue={account.mirror_holder ?? ""}
                placeholder="¿Quién paga realmente esta deuda?"
                className={inputCls}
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

      {state.errors.length > 0 && <p role="alert" className="mt-2 text-xs text-danger">{state.errors.join("; ")}</p>}
      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Guardar cambios"}
        </button>
      </div>
    </form>
  );
}
