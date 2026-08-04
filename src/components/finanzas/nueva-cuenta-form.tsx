"use client";

import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { createAccountAction, type CuentaState } from "@/app/finanzas/actions";
import { useAlGuardar } from "@/components/ui/al-guardar";
import { MensajeError } from "@/components/ui/paneles";
import { avisar } from "@/components/ui/avisar";
import { KIND_LABEL, MONEDAS, CREDIT_TYPES } from "@/lib/finanzas/dominio";
import Modal from "@/components/ui/modal";
import FrenteSelect, { type Frente } from "./frente-select";
import CampoMonto from "@/components/ui/campo-monto";
import Campo, { campoCls } from "@/components/ui/campo";
import CampoNumero from "@/components/ui/campo-numero";
import { clasesBoton } from "@/components/ui/boton";

const inicial: CuentaState = { ok: false, errors: [] };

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
  const [state, formAction, pending] = useActionState(createAccountAction, inicial);

  // Cierra SOLO si guardó. Antes se cerraba pase lo que pase, así que un alta
  // rechazada se veía igual que una exitosa.
  useAlGuardar(state, () => {
    avisar.exito("Cuenta creada");
    setOpen(false);
  });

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
        <form action={formAction}>
          {/* `key` por intento: React 19 resetea el formulario al terminar la
              acción, así que sin remontar los campos con los valores devueltos
              un error de validación borraría todo lo tecleado. */}
          <div className="grid grid-cols-2 gap-3" key={state.intento ?? 0}>
        <Campo label="Tipo">
          {/* `defaultValue` y no `value`: un `<select>` controlado no
              sobrevive al reseteo que React 19 hace al terminar la acción
              —React le fija la propiedad pero no el atributo `selected`, así
              que `reset()` lo manda a su primera opción mientras el estado
              sigue diciendo otra cosa—. Los `<input>` controlados sí aguantan:
              ahí React escribe el atributo. */}
          <select
            name="kind"
            defaultValue={kind}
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

        <Campo label="Nombre" className="col-span-2" error={state.campos?.name}>
          <input
            maxLength={60}
            name="name"
            defaultValue={state.valores?.name ?? ""}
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
            defaultValue={state.valores?.institution ?? ""}
            placeholder="Ej. BBVA"
            className={campoCls}
            autoComplete="off"
          />
        </Campo>
        {/* Solo donde hay plástico con número: sirve para distinguir dos
            tarjetas del mismo banco de un vistazo. */}
        {(isCard || kind === "debit") && (
          <Campo label="Últimos 4 dígitos (opcional)" error={state.campos?.account_mask}>
            {/* `inputMode="numeric"` solo pide el teclado numérico en el
                teléfono: en escritorio no impide nada, y aquí se colaban
                letras. `CampoNumero` las bloquea antes de que entren. */}
            <CampoNumero
              name="account_mask"
            defaultValue={state.valores?.account_mask ?? ""}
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
            defaultValue={moneda}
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
          error={state.campos?.saldo}
        >
          <CampoMonto
            name="saldo"
            defaultValue={state.valores?.saldo ?? ""}
            className={campoCls}
          />
        </Campo>

        {isCard && (
          <>
            <Campo label={`Límite de crédito (${moneda})`} className="col-span-2">
              <CampoMonto
                name="credit_limit"
                defaultValue={state.valores?.credit_limit ?? ""}
                className={campoCls}
              />
            </Campo>
            <Campo label="Día de corte" error={state.campos?.cut_day}>
              <CampoNumero
                name="cut_day"
                defaultValue={state.valores?.cut_day ?? ""}
                className={campoCls}
              />
            </Campo>
            <Campo label="Día de pago" error={state.campos?.due_day}>
              <CampoNumero
                name="due_day"
                defaultValue={state.valores?.due_day ?? ""}
                className={campoCls}
              />
            </Campo>
          </>
        )}
        {isCredito && (
          <>
            <Campo label="Tasa de interés anual (%, informativa)" error={state.campos?.interest_rate}>
              <CampoNumero
                decimales={2}
                maxLength={6}
                name="interest_rate"
                defaultValue={state.valores?.interest_rate ?? ""}
                placeholder="Ej. 10.25"
                className={campoCls}
              />
            </Campo>
            <Campo label="CAT (%, informativo)" error={state.campos?.interest_rate_cat}>
              <CampoNumero
                decimales={2}
                maxLength={6}
                name="interest_rate_cat"
                defaultValue={state.valores?.interest_rate_cat ?? ""}
                placeholder="Ej. 11.90"
                className={campoCls}
              />
            </Campo>
            <Campo label={`Próxima mensualidad (${moneda})`}>
              <CampoMonto
                name="installment_amount"
                defaultValue={state.valores?.installment_amount ?? ""}
                className={campoCls}
              />
            </Campo>
            <Campo label="Plazo total (meses)" error={state.campos?.installments_total}>
              <CampoNumero
                name="installments_total"
                defaultValue={state.valores?.installments_total ?? ""}
                placeholder="Ej. 204"
                className={campoCls}
              />
            </Campo>
            <Campo label="Pagos que llevas" error={state.campos?.installments_paid}>
              <CampoNumero
                name="installments_paid"
                defaultValue={state.valores?.installments_paid ?? ""}
                placeholder="Ej. 38"
                className={campoCls}
              />
            </Campo>
            <Campo label="Día de pago (opcional)" error={state.campos?.due_day}>
              <CampoNumero
                name="due_day"
                defaultValue={state.valores?.due_day ?? ""}
                className={campoCls}
              />
            </Campo>
          </>
        )}
        {isPrestamo && (
          <Campo
            label="Día de pago (opcional)"
            className="col-span-2"
            error={state.campos?.due_day}
          >
            <CampoNumero
              name="due_day"
              defaultValue={state.valores?.due_day ?? ""}
              className={campoCls}
            />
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

          {/* El resumen al pie: cada problema ya sale junto a su campo, pero
              si el que falla quedó fuera de la vista al desplazarse, esto es lo
              que evita que el formulario parezca no responder. */}
          <MensajeError errores={state.errors} />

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
