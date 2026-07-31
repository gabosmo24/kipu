"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { createAccountAction } from "@/app/finanzas/actions";
import { KIND_LABEL, MONEDAS, CREDIT_TYPES } from "@/lib/finanzas/dominio";
import Modal from "@/components/ui/modal";
import FrenteSelect, { type Frente } from "./frente-select";
import CampoMonto from "@/components/ui/campo-monto";

const KINDS = ["debit", "cash", "credit_card", "credito", "prestamo", "investment", "bien"] as const;

const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

export type CreditoOpcion = { id: string; name: string };

export default function NuevaCuentaForm({
  frentes = [],
  creditos = [],
  kindInicial = "debit",
  label = "Nueva cuenta",
  kinds,
}: {
  frentes?: Frente[];
  /** Créditos existentes, para ligar un bien al que lo financia. */
  creditos?: CreditoOpcion[];
  /** Tipo preseleccionado: se abre desde Tarjetas o desde Créditos. */
  kindInicial?: (typeof KINDS)[number];
  /** Texto del botón; el formulario es el mismo en todos lados. */
  label?: string;
  /** Tipos que se pueden elegir aquí. Sin esto, todos: desde Tarjetas solo
   *  tiene sentido dar de alta plásticos, y desde Créditos solo deudas. */
  kinds?: Array<(typeof KINDS)[number]>;
}) {
  const [open, setOpen] = useState(false);
  const opciones = kinds && kinds.length > 0 ? kinds : KINDS;
  const [kind, setKind] = useState<(typeof KINDS)[number]>(kindInicial);
  // La divisa elegida se muestra en las etiquetas de los montos.
  const [moneda, setMoneda] = useState(MONEDAS[0].code);
  const [pending, startTransition] = useTransition();

  const isCard = kind === "credit_card";
  const isCredito = kind === "credito";
  const isPrestamo = kind === "prestamo";
  const isBien = kind === "bien";
  const esDeudaKind = isCard || isCredito || isPrestamo;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded-app bg-accent px-3.5 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover"
      >
        <Plus size={16} /> {label}
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title={label} wide>
        <form
          action={(fd) =>
            startTransition(async () => {
              await createAccountAction(fd);
              setOpen(false);
            })
          }
        >
          <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Tipo</label>
          <select
            name="kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as (typeof KINDS)[number])}
            className={inputCls}
          >
            {opciones.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </div>
        {isCredito ? (
          <div>
            <label className={labelCls}>Tipo de crédito</label>
            <select name="credit_type" defaultValue="personal" className={inputCls}>
              {CREDIT_TYPES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <FrenteSelect frentes={frentes} />
        )}

        <div className="col-span-2">
          <label className={labelCls}>Nombre</label>
          <input
            name="name"
            required
            placeholder={isBien ? "Ej. Casa, Auto, Terreno" : "Ej. BBVA Nómina"}
            className={inputCls}
            autoComplete="off"
          />
          {isBien && (
            <p className="mt-1 text-[11px] leading-snug text-muted">
              Un bien vale dinero y suma a tu patrimonio, pero no es dinero disponible: no tiene
              movimientos. Su valor lo actualizas cuando quieras.
            </p>
          )}
        </div>
        <div>
          <label className={labelCls}>
            {kind === "cash"
              ? "Dónde lo guardas (opcional)"
              : isPrestamo
                ? "Quién te prestó (opcional)"
                : "Institución (opcional)"}
          </label>
          <input name="institution" placeholder="Ej. BBVA" className={inputCls} autoComplete="off" />
        </div>
        {/* Solo donde hay plástico con número: sirve para distinguir dos
            tarjetas del mismo banco de un vistazo. */}
        {(isCard || kind === "debit") && (
          <div>
            <label className={labelCls}>Últimos 4 dígitos (opcional)</label>
            <input
              name="account_mask"
              inputMode="numeric"
              maxLength={4}
              placeholder="Ej. 4732"
              className={inputCls}
              autoComplete="off"
            />
          </div>
        )}
        <div>
          <label className={labelCls}>Divisa</label>
          <select
            name="currency"
            value={moneda}
            onChange={(e) => setMoneda(e.target.value)}
            className={inputCls}
          >
            {MONEDAS.map((m) => (
              <option key={m.code} value={m.code}>
                {m.code}
              </option>
            ))}
          </select>
        </div>

        <div className="col-span-2">
          <label className={labelCls}>
            {isBien
              ? `Valor actual (${moneda})`
              : isCredito
                ? `Saldo para liquidar hoy, según tu banco (${moneda})`
                : esDeudaKind
                ? `Saldo / deuda actual (${moneda})`
                : `Saldo actual (${moneda})`}
          </label>
          <CampoMonto name="saldo" className={inputCls} />
          {isCredito && (
            <p className="mt-1 text-[11px] leading-snug text-muted">
              Este monto queda como el corte de arranque. De aquí en adelante el saldo baja con
              el capital de los pagos que registres, y con “Cotejar con el banco” lo vuelves a
              ajustar cuando quieras.
            </p>
          )}
        </div>

        {isCard && (
          <>
            <div className="col-span-2">
              <label className={labelCls}>Límite de crédito ({moneda})</label>
              <CampoMonto name="credit_limit" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Día de corte</label>
              <input name="cut_day" type="number" min="1" max="31" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Día de pago</label>
              <input name="due_day" type="number" min="1" max="31" className={inputCls} />
            </div>
          </>
        )}
        {isCredito && (
          <>
            <div>
              <label className={labelCls}>Tasa de interés anual (%, informativa)</label>
              <input
                name="interest_rate"
                type="number"
                step="0.01"
                min="0"
                max="200"
                placeholder="Ej. 10.25"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>CAT (%, informativo)</label>
              <input
                name="interest_rate_cat"
                type="number"
                step="0.01"
                min="0"
                max="200"
                placeholder="Ej. 11.90"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Próxima mensualidad ({moneda})</label>
              <CampoMonto name="installment_amount" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Plazo total (meses)</label>
              <input name="installments_total" type="number" min="1" max="600" placeholder="Ej. 204" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Pagos que llevas</label>
              <input name="installments_paid" type="number" min="0" max="600" placeholder="Ej. 38" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Día de pago (opcional)</label>
              <input name="due_day" type="number" min="1" max="31" className={inputCls} />
            </div>
          </>
        )}
        {isPrestamo && (
          <div className="col-span-2">
            <label className={labelCls}>Día de pago (opcional)</label>
            <input name="due_day" type="number" min="1" max="31" className={inputCls} />
          </div>
        )}
        {isBien && creditos.length > 0 && (
          <div className="col-span-2">
            <label className={labelCls}>Crédito que lo financia (opcional)</label>
            <select name="bien_credito_id" defaultValue="" className={inputCls}>
              <option value="">Sin crédito</option>
              {creditos.map((cr) => (
                <option key={cr.id} value={cr.id}>
                  {cr.name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] leading-snug text-muted">
              Si lo ligas, verás cuánto del bien ya es tuyo (valor menos deuda).
            </p>
          </div>
        )}
      </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-app px-3 py-2 text-sm text-muted hover:bg-surface-2"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={pending}
              className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              {pending ? "Guardando…" : "Guardar cuenta"}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
