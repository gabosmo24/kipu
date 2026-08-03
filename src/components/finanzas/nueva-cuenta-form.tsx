"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { createAccountAction } from "@/app/finanzas/actions";
import { KIND_LABEL, MONEDAS, CREDIT_TYPES } from "@/lib/finanzas/dominio";
import Modal from "@/components/ui/modal";
import FrenteSelect, { type Frente } from "./frente-select";
import CampoMonto from "@/components/ui/campo-monto";
import Campo, { campoCls } from "@/components/ui/campo";
import CampoNumero from "@/components/ui/campo-numero";
import { clasesBoton } from "@/components/ui/boton";

const KINDS = ["debit", "cash", "credit_card", "credito", "prestamo", "investment", "bien"] as const;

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
        className={clasesBoton()}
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
        <Campo label="Tipo">
          <select
            name="kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as (typeof KINDS)[number])}
            className={campoCls}
          >
            {opciones.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </Campo>
        {isCredito ? (
          <Campo label="Tipo de crédito">
            <select name="credit_type" defaultValue="personal" className={campoCls}>
              {CREDIT_TYPES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </Campo>
        ) : (
          <FrenteSelect frentes={frentes} />
        )}

        <Campo label="Nombre" className="col-span-2">
          <input
            maxLength={60}
            name="name"
            required
            placeholder={isBien ? "Ej. Casa, Auto, Terreno" : "Ej. BBVA Nómina"}
            className={campoCls}
            autoComplete="off"
          />
          {isBien && (
            <p className="mt-1 text-micro leading-snug text-muted">
              Un bien vale dinero y suma a tu patrimonio, pero no es dinero disponible: no tiene
              movimientos. Su valor lo actualizas cuando quieras.
            </p>
          )}
        </Campo>
        <Campo
          label={
            kind === "cash"
              ? "Dónde lo guardas (opcional)"
              : isPrestamo
                ? "Quién te prestó (opcional)"
                : "Institución (opcional)"
          }
        >
          <input
            maxLength={40}
            name="institution"
            placeholder="Ej. BBVA"
            className={campoCls}
            autoComplete="off"
          />
        </Campo>
        {/* Solo donde hay plástico con número: sirve para distinguir dos
            tarjetas del mismo banco de un vistazo. */}
        {(isCard || kind === "debit") && (
          <Campo label="Últimos 4 dígitos (opcional)">
            {/* `inputMode="numeric"` solo pide el teclado numérico en el
                teléfono: en escritorio no impide nada, y aquí se colaban
                letras. `CampoNumero` las bloquea antes de que entren. */}
            <CampoNumero
              name="account_mask"
              maxLength={4}
              placeholder="Ej. 4732"
              className={campoCls}
              autoComplete="off"
            />
          </Campo>
        )}
        <Campo label="Divisa">
          <select
            name="currency"
            value={moneda}
            onChange={(e) => setMoneda(e.target.value)}
            className={campoCls}
          >
            {MONEDAS.map((m) => (
              <option key={m.code} value={m.code}>
                {m.code}
              </option>
            ))}
          </select>
        </Campo>

        {/* La explicación va por `ayuda` y no como un `<p>` suelto: así queda
            enlazada al campo con `aria-describedby` y un lector la lee. Como
            párrafo aparte se veía, pero para él no existía. */}
        <Campo
          className="col-span-2"
          label={
            isBien
              ? `Valor actual (${moneda})`
              : isCredito
                ? `Saldo para liquidar hoy, según tu banco (${moneda})`
                : esDeudaKind
                  ? `Saldo / deuda actual (${moneda})`
                  : `Saldo actual (${moneda})`
          }
          ayuda={
            isCredito
              ? "Este monto queda como el corte de arranque. De aquí en adelante el saldo baja con el capital de los pagos que registres, y con “Cotejar con el banco” lo vuelves a ajustar cuando quieras."
              : undefined
          }
        >
          <CampoMonto name="saldo" className={campoCls} />
        </Campo>

        {isCard && (
          <>
            <Campo label={`Límite de crédito (${moneda})`} className="col-span-2">
              <CampoMonto name="credit_limit" className={campoCls} />
            </Campo>
            <Campo label="Día de corte">
              <CampoNumero name="cut_day" className={campoCls} />
            </Campo>
            <Campo label="Día de pago">
              <CampoNumero name="due_day" className={campoCls} />
            </Campo>
          </>
        )}
        {isCredito && (
          <>
            <Campo label="Tasa de interés anual (%, informativa)">
              <CampoNumero decimales={2}
            maxLength={6}
            name="interest_rate"
            placeholder="Ej. 10.25"
            className={campoCls}
          />
            </Campo>
            <Campo label="CAT (%, informativo)">
              <CampoNumero decimales={2}
            maxLength={6}
            name="interest_rate_cat"
            placeholder="Ej. 11.90"
            className={campoCls}
          />
            </Campo>
            <Campo label={`Próxima mensualidad (${moneda})`}>
              <CampoMonto name="installment_amount" className={campoCls} />
            </Campo>
            <Campo label="Plazo total (meses)">
              <CampoNumero name="installments_total" placeholder="Ej. 204" className={campoCls} />
            </Campo>
            <Campo label="Pagos que llevas">
              <CampoNumero name="installments_paid" placeholder="Ej. 38" className={campoCls} />
            </Campo>
            <Campo label="Día de pago (opcional)">
              <CampoNumero name="due_day" className={campoCls} />
            </Campo>
          </>
        )}
        {isPrestamo && (
          <Campo label="Día de pago (opcional)" className="col-span-2">
            <CampoNumero name="due_day" className={campoCls} />
          </Campo>
        )}
        {isBien && creditos.length > 0 && (
          <Campo label="Crédito que lo financia (opcional)" className="col-span-2">
            <select name="bien_credito_id" defaultValue="" className={campoCls}>
              <option value="">Sin crédito</option>
              {creditos.map((cr) => (
                <option key={cr.id} value={cr.id}>
                  {cr.name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-micro leading-snug text-muted">
              Si lo ligas, verás cuánto del bien ya es tuyo (valor menos deuda).
            </p>
          </Campo>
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
              className={clasesBoton()}
            >
              {pending ? "Guardando…" : "Guardar cuenta"}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
