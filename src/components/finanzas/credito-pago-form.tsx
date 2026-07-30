"use client";

import { useActionState, useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { pagarCreditoAction, type CreditoState } from "@/app/finanzas/creditos/actions";
import { mxn, todayMx } from "@/lib/finanzas/dominio";
import { interesDelPeriodo } from "@/lib/finanzas/amortizacion";
import { useModalClose } from "@/components/ui/modal";
import CampoMonto from "@/components/ui/campo-monto";

const inicial: CreditoState = { ok: false, errors: [] };

const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

export type CuentaOrigen = { id: string; name: string; balance: number };
export type ConceptoPrevio = { label: string; monto: number };

type Fila = { id: number; label: string; monto: string };

let siguienteId = 1;

/**
 * Registra un pago del crédito **tal como lo desglosa el banco**: el usuario
 * captura capital, intereses y los conceptos que traiga su estado de cuenta
 * (seguros, comisiones). El saldo baja exactamente el capital capturado, así
 * la información siempre coincide con el banco.
 *
 * Los nombres de los conceptos se recuerdan del pago anterior.
 */
export default function CreditoPagoForm({
  accountId,
  saldo,
  tasaAnual,
  mensualidad,
  origenes,
  conceptosPrevios = [],
  onDone,
  modo = "credito",
}: {
  accountId: string;
  saldo: number;
  tasaAnual: number | null;
  mensualidad: number | null;
  origenes: CuentaOrigen[];
  /** Conceptos del pago anterior: sirven de plantilla. */
  conceptosPrevios?: ConceptoPrevio[];
  onDone?: () => void;
  /** Un préstamo no lleva desglose: el abono baja completo. */
  modo?: "credito" | "prestamo";
}) {
  const esPrestamoModo = modo === "prestamo";
  const cerrarModal = useModalClose();
  const [state, formAction, pending] = useActionState(pagarCreditoAction, inicial);

  const [monto, setMonto] = useState(mensualidad ? mensualidad.toFixed(2) : "");
  const [capital, setCapital] = useState("");
  const [interes, setInteres] = useState("");
  const [filas, setFilas] = useState<Fila[]>(() =>
    conceptosPrevios
      .filter((c) => c.label !== "Sin desglosar")
      .map((c) => ({ id: siguienteId++, label: c.label, monto: c.monto.toFixed(2) }))
  );
  const [mensual, setMensual] = useState(true);

  useEffect(() => {
    if (state.ok) {
      onDone?.();
      cerrarModal();
    }
  }, [state, onDone, cerrarModal]);

  const montoNum = Number(monto) || 0;
  const desglosado =
    (Number(capital) || 0) +
    (Number(interes) || 0) +
    filas.reduce((s, f) => s + (Number(f.monto) || 0), 0);
  const resto = montoNum - desglosado;
  const excede = desglosado > montoNum + 0.004;
  const hayDesglose = desglosado > 0;
  const interesSugerido = interesDelPeriodo(saldo, tasaAnual);

  if (esPrestamoModo) {
    return (
      <AbonoSimple
        accountId={accountId}
        saldo={saldo}
        origenes={origenes}
        formAction={formAction}
        pending={pending}
        errores={state.errors}
        cerrar={cerrarModal}
      />
    );
  }

  return (
    <form action={formAction}>
      <input type="hidden" name="account_id" value={accountId} />
      <input type="hidden" name="mensualidad" value={mensual ? "on" : "off"} />

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Monto total del pago</label>
          <CampoMonto name="amount" value={monto} onValueChange={setMonto} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Fecha</label>
          <input name="date" type="date" defaultValue={todayMx()} className={inputCls} />
        </div>

        <div className="col-span-2">
          <label className={labelCls}>Sale de</label>
          <select name="source_id" defaultValue={origenes[0]?.id ?? ""} className={inputCls}>
            <option value="">Sin afectar cuentas (domiciliado o pago en efectivo)</option>
            {origenes.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} · {mxn(o.balance)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Desglose como viene en el estado de cuenta */}
      <div className="mt-4 rounded-app border border-line p-3">
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-xs font-medium">Desglose del pago</div>
          <div className="text-[11px] text-muted">
            Solo el capital baja tu deuda
          </div>
        </div>

        <div className="mt-2.5 space-y-2">
          <div className="flex items-center gap-2">
            <span className="w-full min-w-0 text-sm">Pago a capital</span>
            <div className="w-36 shrink-0">
              <CampoMonto
                name="capital"
                value={capital}
                onValueChange={setCapital}
                className={`${inputCls} text-right`}
              />
            </div>
            <span className="w-7 shrink-0" />
          </div>

          <div className="flex items-center gap-2">
            <span className="w-full min-w-0 text-sm">
              Intereses
              {tasaAnual != null && interesSugerido > 0 && (
                <button
                  type="button"
                  onClick={() => setInteres(interesSugerido.toFixed(2))}
                  className="ml-2 text-[11px] text-accent hover:opacity-80"
                >
                  usar {mxn(interesSugerido)}
                </button>
              )}
            </span>
            <div className="w-36 shrink-0">
              <CampoMonto
                name="interes"
                value={interes}
                onValueChange={setInteres}
                className={`${inputCls} text-right`}
              />
            </div>
            <span className="w-7 shrink-0" />
          </div>

          {filas.map((f) => (
            <div key={f.id} className="flex items-center gap-2">
              <input
                name="concepto_label"
                value={f.label}
                onChange={(e) =>
                  setFilas((prev) =>
                    prev.map((x) => (x.id === f.id ? { ...x, label: e.target.value } : x))
                  )
                }
                placeholder="Ej. Vida y desempleo"
                autoComplete="off"
                className={`${inputCls} min-w-0`}
              />
              <div className="w-36 shrink-0">
                <CampoMonto
                  name="concepto_monto"
                  value={f.monto}
                  onValueChange={(v) =>
                    setFilas((prev) => prev.map((x) => (x.id === f.id ? { ...x, monto: v } : x)))
                  }
                  className={`${inputCls} text-right`}
                />
              </div>
              <button
                type="button"
                onClick={() => setFilas((prev) => prev.filter((x) => x.id !== f.id))}
                className="w-7 shrink-0 rounded-app p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-danger"
                aria-label="Quitar concepto"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            setFilas((prev) => [...prev, { id: siguienteId++, label: "", monto: "" }])
          }
          className="mt-2.5 inline-flex items-center gap-1 text-xs text-accent hover:opacity-80"
        >
          <Plus size={13} /> Agregar concepto
        </button>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-[11px]">
          <span className="text-muted">
            Desglosado <span className="font-mono text-text">{mxn(desglosado)}</span> de{" "}
            <span className="font-mono text-text">{mxn(montoNum)}</span>
          </span>
          {excede ? (
            <span className="text-danger">
              El desglose pasa del pago por {mxn(desglosado - montoNum)}
            </span>
          ) : resto > 0.004 && hayDesglose ? (
            <span className="text-warning">
              Faltan {mxn(resto)} por desglosar · se guardan como “Sin desglosar”
            </span>
          ) : !hayDesglose ? (
            <span className="text-muted">
              Si no desglosas, Kipu lo estima con la tasa
              {tasaAnual != null ? ` (${tasaAnual}%)` : ""}
            </span>
          ) : (
            <span className="text-success">Cuadra con el pago</span>
          )}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="col-span-2 flex items-center gap-2 rounded-app border border-line px-3 py-2">
          <input
            type="checkbox"
            checked={mensual}
            onChange={(e) => setMensual(e.target.checked)}
            className="size-4 accent-[var(--color-accent)]"
          />
          <span className="text-sm font-medium">Cuenta como mensualidad</span>
          <span className="text-xs text-muted">
            desmárcalo si es un pago extra fuera del plan
          </span>
        </label>
        <div className="col-span-2">
          <label className={labelCls}>Nota (opcional)</label>
          <input
            name="nota"
            placeholder="Ej. mensualidad de julio"
            className={inputCls}
            autoComplete="off"
          />
        </div>
      </div>

      {hayDesglose && (Number(capital) || 0) === 0 && !excede && (
        <p className="mt-3 text-xs text-warning">
          Con capital en 0 tu deuda no baja: revisa el estado de cuenta.
        </p>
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
          disabled={pending || excede}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Registrando…" : "Registrar pago"}
        </button>
      </div>
    </form>
  );
}

/** Préstamo informal: un abono simple, sin desglose. */
function AbonoSimple({
  accountId,
  saldo,
  origenes,
  formAction,
  pending,
  errores,
  cerrar,
}: {
  accountId: string;
  saldo: number;
  origenes: CuentaOrigen[];
  formAction: (fd: FormData) => void;
  pending: boolean;
  errores: string[];
  cerrar: () => void;
}) {
  const [monto, setMonto] = useState("");
  const montoNum = Number(monto) || 0;

  return (
    <form action={formAction}>
      <input type="hidden" name="account_id" value={accountId} />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Monto del abono</label>
          <CampoMonto name="amount" value={monto} onValueChange={setMonto} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Fecha</label>
          <input name="date" type="date" defaultValue={todayMx()} className={inputCls} />
        </div>
        <div className="col-span-2">
          <label className={labelCls}>Sale de</label>
          <select name="source_id" defaultValue={origenes[0]?.id ?? ""} className={inputCls}>
            <option value="">Sin afectar cuentas</option>
            {origenes.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} · {mxn(o.balance)}
              </option>
            ))}
          </select>
        </div>
        {montoNum > 0 && (
          <p className="col-span-2 rounded-app border border-line bg-surface-2 px-3 py-2 text-[11px] text-muted">
            Tu deuda quedaría en{" "}
            <span className="font-mono text-text">
              {mxn(Math.max(0, saldo - Math.min(montoNum, saldo)))}
            </span>
            .
          </p>
        )}
        <div className="col-span-2">
          <label className={labelCls}>Nota (opcional)</label>
          <input name="nota" className={inputCls} autoComplete="off" />
        </div>
      </div>

      {errores.length > 0 && <p className="mt-3 text-xs text-danger">{errores.join("; ")}</p>}

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={cerrar}
          className="rounded-app px-3 py-2 text-sm text-muted hover:bg-surface-2"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Registrando…" : "Registrar abono"}
        </button>
      </div>
    </form>
  );
}
