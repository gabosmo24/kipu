"use client";

import { useActionState, useEffect, useState } from "react";
import {
  guardarDatosCreditoAction,
  type CreditoState,
} from "@/app/finanzas/creditos/actions";
import { CREDIT_TYPES, mxn } from "@/lib/finanzas/dominio";
import {
  crecimientoQueCuadra,
  mensualidadFrancesa,
  pagosParaLiquidarCreciente,
  tasaImplicita,
} from "@/lib/finanzas/amortizacion";
import { useModalClose } from "@/components/ui/modal";
import CampoMonto from "@/components/ui/campo-monto";
import type { FinancialAccount } from "@/lib/finanzas/types";

const inicial: CreditoState = { ok: false, errors: [] };

const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

/**
 * Datos del crédito. Mientras se capturan, avisa si la tasa, el plazo y la
 * mensualidad no cuadran entre sí: casi siempre significa que la mensualidad
 * trae conceptos aparte o que la tasa del contrato no es la que se cree.
 */
export default function CreditoDatosForm({ cuenta }: { cuenta: FinancialAccount }) {
  const cerrarModal = useModalClose();
  const [state, formAction, pending] = useActionState(guardarDatosCreditoAction, inicial);
  const [tasa, setTasa] = useState(cuenta.interest_rate_tia?.toString() ?? "");
  const [plazo, setPlazo] = useState(cuenta.installments_total?.toString() ?? "");
  const [hechos, setHechos] = useState(cuenta.installments_paid?.toString() ?? "");
  const [mensualidad, setMensualidad] = useState(
    cuenta.installment_amount ? cuenta.installment_amount.toFixed(2) : ""
  );
  const [seguros, setSeguros] = useState(
    cuenta.payment_extras ? cuenta.payment_extras.toFixed(2) : ""
  );
  const [variable, setVariable] = useState(cuenta.rate_variable);
  const [crecimiento, setCrecimiento] = useState(
    cuenta.payment_growth_pct?.toString() ?? ""
  );

  useEffect(() => {
    if (state.ok) cerrarModal();
  }, [state, cerrarModal]);

  const saldo = cuenta.balance;
  const tasaN = Number(tasa) || null;
  const plazoN = Number(plazo) || null;
  const hechosN = Number(hechos) || 0;
  const pagoN = Number(mensualidad) || 0;
  const segurosN = Number(seguros) || 0;
  const servicio = pagoN - segurosN;

  const crecimientoN = Number(crecimiento) || 0;
  const faltanPorPlazo = plazoN ? plazoN - hechosN : null;
  const faltanPorCalculo =
    saldo > 0 && servicio > 0
      ? pagosParaLiquidarCreciente(saldo, tasaN, servicio, crecimientoN)
      : null;
  const descuadre =
    faltanPorPlazo != null && faltanPorCalculo != null
      ? faltanPorCalculo - faltanPorPlazo
      : null;
  const pagoNecesario =
    faltanPorPlazo && faltanPorPlazo > 0 && saldo > 0
      ? mensualidadFrancesa(saldo, tasaN, faltanPorPlazo)
      : null;
  const tasaQueCuadra =
    faltanPorPlazo && faltanPorPlazo > 0 && servicio > 0
      ? tasaImplicita(saldo, servicio, faltanPorPlazo)
      : null;
  // Si el crédito es de pago creciente, lo que hay que cuadrar es el aumento.
  const crecimientoSugerido =
    faltanPorPlazo && faltanPorPlazo > 0 && servicio > 0
      ? crecimientoQueCuadra(saldo, tasaN, servicio, faltanPorPlazo)
      : null;

  return (
    <form action={formAction}>
      <input type="hidden" name="account_id" value={cuenta.id} />

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Tipo de crédito</label>
          <select
            name="credit_type"
            defaultValue={cuenta.credit_type ?? "personal"}
            className={inputCls}
          >
            {CREDIT_TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Tasa de interés anual (%)</label>
          <input
            name="interest_rate"
            type="number"
            step="0.01"
            min="0"
            max="200"
            value={tasa}
            onChange={(e) => setTasa(e.target.value)}
            placeholder="Ej. 10.25"
            className={inputCls}
          />
        </div>

        <div>
          <label className={labelCls}>CAT (informativo)</label>
          <input
            name="interest_rate_cat"
            type="number"
            step="0.01"
            min="0"
            max="200"
            defaultValue={cuenta.interest_rate_cat ?? ""}
            placeholder="Ej. 11.90"
            className={inputCls}
          />
        </div>
        <label className="col-span-2 flex items-center gap-2 rounded-app border border-line px-3 py-2">
          <input
            type="checkbox"
            name="rate_variable"
            checked={variable}
            onChange={(e) => setVariable(e.target.checked)}
            className="size-4 accent-[var(--color-accent)]"
          />
          <span className="text-sm font-medium">Tasa variable</span>
          <span className="text-xs text-muted">
            el banco la mueve; actualízala aquí cuando cambie
          </span>
        </label>

        <div>
          <label className={labelCls}>Mensualidad</label>
          <CampoMonto
            name="installment_amount"
            value={mensualidad}
            onValueChange={setMensualidad}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>De eso, seguros (opcional)</label>
          <CampoMonto
            name="payment_extras"
            value={seguros}
            onValueChange={setSeguros}
            placeholder="0.00"
            className={inputCls}
          />
        </div>

        <div>
          <label className={labelCls}>La mensualidad sube al año (%)</label>
          <input
            name="payment_growth_pct"
            type="number"
            step="0.01"
            min="0"
            max="50"
            value={crecimiento}
            onChange={(e) => setCrecimiento(e.target.value)}
            placeholder="0 si es fija"
            className={inputCls}
          />
        </div>
        <div className="hidden sm:block" aria-hidden />

        <div>
          <label className={labelCls}>Plazo total (meses)</label>
          <input
            name="installments_total"
            type="number"
            min="1"
            max="600"
            value={plazo}
            onChange={(e) => setPlazo(e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Pagos que llevas</label>
          <input
            name="installments_paid"
            type="number"
            min="0"
            max="600"
            value={hechos}
            onChange={(e) => setHechos(e.target.value)}
            className={inputCls}
          />
        </div>

        <div>
          <label className={labelCls}>Día de pago</label>
          <input
            name="due_day"
            type="number"
            min="1"
            max="31"
            defaultValue={cuenta.due_day ?? ""}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Próximo pago</label>
          <input
            name="next_due_date"
            type="date"
            defaultValue={cuenta.next_due_date ?? ""}
            className={inputCls}
          />
        </div>

        <div className="col-span-2">
          <label className={labelCls}>Monto original del crédito (opcional)</label>
          <CampoMonto
            name="total_principal"
            defaultValue={cuenta.total_principal ? cuenta.total_principal.toFixed(2) : ""}
            className={inputCls}
          />
        </div>
      </div>

      {faltanPorCalculo !== null && faltanPorPlazo !== null && (
        <div className="mt-3 rounded-app border border-line bg-surface-2 px-3 py-2.5 text-[11px] leading-snug">
          <div className="text-muted">
            Con esta tasa y este pago, tu saldo de{" "}
            <span className="font-mono text-text">{mxn(saldo)}</span> se liquida en{" "}
            <span className="font-mono text-text">{faltanPorCalculo}</span> pagos. Por plazo te
            faltan <span className="font-mono text-text">{faltanPorPlazo}</span>.
          </div>
          {descuadre !== null && Math.abs(descuadre) > 2 && (
            <div className="mt-1.5 text-warning">
              Para que cuadre en {faltanPorPlazo} pagos:{" "}
              {crecimientoSugerido != null && crecimientoSugerido > 0 && (
                <>
                  la mensualidad tendría que subir{" "}
                  <span className="font-mono">{crecimientoSugerido.toFixed(2)}%</span> al año
                  {" "}(campo de arriba)
                </>
              )}
              {crecimientoSugerido != null && crecimientoSugerido > 0 ? ", o bien " : ""}
              {pagoNecesario != null && (
                <>
                  pagar <span className="font-mono">{mxn(pagoNecesario + segurosN)}</span> fijos
                </>
              )}
              {tasaQueCuadra != null && (
                <>
                  {" "}
                  o tener tasa <span className="font-mono">{tasaQueCuadra.toFixed(2)}%</span>
                </>
              )}
              . En un crédito de pago creciente esto es normal: captura el aumento anual y la
              proyección se acomoda.
            </div>
          )}
        </div>
      )}

      {servicio <= 0 && pagoN > 0 && (
        <p className="mt-3 text-xs text-danger">Los seguros no pueden ser todo el pago.</p>
      )}

      {state.errors.length > 0 && (
        <p className="mt-3 text-xs text-danger">{state.errors.join("; ")}</p>
      )}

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
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Guardar datos"}
        </button>
      </div>
    </form>
  );
}
