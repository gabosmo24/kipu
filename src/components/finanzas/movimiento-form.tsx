"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Users } from "lucide-react";
import {
  createMovimientoAction,
  type MovimientoState,
} from "@/app/finanzas/actions";
import { mxn, todayMx, esBien, esCredito, esPrestamo, esActivo } from "@/lib/finanzas/dominio";
import CategoriaSelect from "./categoria-select";
import { useProyectosAgenda } from "@/components/agenda/proyectos-context";
import type { FinancialAccount, Receivable, Subcategory } from "@/lib/finanzas/types";
import PlanCobro from "./plan-cobro";
import DeudorInput from "./deudor-input";
import CampoMonto from "@/components/ui/campo-monto";

const initial: MovimientoState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

export default function MovimientoForm({
  accounts,
  subcats = [],
  receivables = [],
  deudores = [],
  tipoFijo,
  accountId,
  proyectoId,
  onDone,
}: {
  accounts: FinancialAccount[];
  subcats?: Subcategory[];
  /** Por-cobrar abiertos, para marcar el ingreso como cobro. */
  receivables?: Receivable[];
  /** Catálogo de deudores para autocompletar el espejo. */
  deudores?: string[];
  /** Fija el tipo y oculta el selector (Egresos / Ingresos). */
  tipoFijo?: "outflow" | "inflow";
  /** Cuenta preseleccionada (al capturar desde el detalle de una cuenta). */
  accountId?: string;
  /** Proyecto preseleccionado (al capturar desde la tarjeta del proyecto). */
  proyectoId?: string;
  onDone?: () => void;
}) {
  const proyectos = useProyectosAgenda();
  const [tipo, setTipo] = useState<"outflow" | "inflow">(tipoFijo ?? "outflow");
  const [categoria, setCategoria] = useState("");
  const [monto, setMonto] = useState("");
  const [esCobro, setEsCobro] = useState(false);
  const [receivableId, setReceivableId] = useState("");
  const [state, formAction, pending] = useActionState(
    createMovimientoAction,
    initial
  );
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);

  // Al guardar con éxito, limpiar el formulario.
  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCategoria("");
      setMonto("");
      setEsCobro(false);
      setReceivableId("");
      onDone?.();
      cerrarModal();
    }
  }, [state, onDone, cerrarModal]);

  const subOptions = subcats.filter((s) => s.category === categoria);
  const esEspejo = tipo === "outflow" && categoria === "espejo";
  const puedeCobrar = tipo === "inflow" && receivables.length > 0;
  const cobro = receivables.find((r) => r.id === receivableId) ?? null;
  // Cualquier cuenta puede recibir el cobro (incluso una tarjeta: ahí baja la
  // deuda), pero un bien no maneja dinero y un crédito solo se mueve con sus
  // pagos registrados.
  const cuentasMovimiento = accounts.filter(
    (a) => !esBien(a.kind) && !esCredito(a.kind) && !esPrestamo(a.kind)
  );
  const cuentasCobro = cuentasMovimiento;
  // Un ingreso entra a una cuenta de la que puedes disponer. Meterlo directo a
  // una tarjeta sería contarlo dos veces: el dinero llega a algún lado y de ahí
  // se paga la tarjeta, que es un pago, no un ingreso.
  const cuentasIngreso = accounts.filter((a) => esActivo(a.kind));

  return (
    <form ref={formRef} action={formAction}>
      <input type="hidden" name="event_type" value={tipo} />

      {!tipoFijo && (
        <div className="mb-3 flex gap-2">
          <button
            type="button"
            onClick={() => setTipo("outflow")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-app border px-3 py-2 text-sm font-medium transition-colors ${
              tipo === "outflow"
                ? "border-danger bg-danger/10 text-danger"
                : "border-line text-muted hover:text-text"
            }`}
          >
            <ArrowUpRight size={16} /> Egreso
          </button>
          <button
            type="button"
            onClick={() => setTipo("inflow")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-app border px-3 py-2 text-sm font-medium transition-colors ${
              tipo === "inflow"
                ? "border-success bg-success/10 text-success"
                : "border-line text-muted hover:text-text"
            }`}
          >
            <ArrowDownLeft size={16} /> Ingreso
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className={labelCls}>Concepto</label>
          <input
            name="name"
            required
            placeholder={
              tipo === "inflow" ? "Ej. Nómina, Venta…" : "Ej. Súper, Renta…"
            }
            autoComplete="off"
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Monto</label>
        <CampoMonto
          name="amount"
          max={cobro ? cobro.amount : undefined}
          placeholder="Monto (MXN)"
          value={monto}
          onValueChange={setMonto}
          className={inputCls}
        />
        </div>
        <div>
          <label className={labelCls}>Fecha</label>
          <input name="event_date" type="date" defaultValue={todayMx()} className={inputCls} />
        </div>
        <div className={esCobro ? "col-span-2" : ""}>
          <label className={labelCls}>
            {esCobro
              ? "¿A qué cuenta entró?"
              : tipo === "inflow"
                ? "Cuenta destino"
                : "Cuenta / forma de pago"}
          </label>
        <select
          name="account_id"
          defaultValue={accountId ?? ""}
          required={esCobro}
          className={inputCls}
        >
          <option value="">{esCobro ? "¿A qué cuenta entró?" : "Sin cuenta"}</option>
          {(esCobro ? cuentasCobro : tipo === "inflow" ? cuentasIngreso : cuentasMovimiento).map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        </div>
        {!esCobro && (
          <div>
            <label className={labelCls}>Categoría</label>
          <CategoriaSelect
            key={tipo}
            tone={tipo === "inflow" ? "in" : "out"}
            onChange={setCategoria}
          />
          </div>
        )}
        {!esCobro && subOptions.length > 0 && (
          <div className="col-span-2">
            <label className={labelCls}>Subcategoría</label>
          <select name="subcategory" defaultValue="" className={inputCls}>
            <option value="">Sin subcategoría</option>
            {subOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          </div>
        )}

        {/* A qué proyecto pertenece. Opcional: la mayoría del dinero no es de
            ningún proyecto en particular. */}
        {proyectos.length > 0 && !esCobro && (
          <div className="col-span-2">
            <label className={labelCls}>Proyecto (opcional)</label>
            <select name="proyecto_id" defaultValue={proyectoId ?? ""} className={inputCls}>
              <option value="">Sin proyecto</option>
              {proyectos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Egreso espejo: lo pagas tú, pero te lo deben. Crea el por-cobrar. */}
        {esEspejo && (
          <div className="col-span-2 grid grid-cols-2 gap-3 rounded-app border border-line bg-surface-2/50 p-3">
            <div className="col-span-2 flex items-center gap-1.5 text-xs font-medium text-muted">
              <Users size={13} className="text-accent" /> Se creará un por-cobrar
            </div>
            <div className="col-span-2">
              <DeudorInput
                name="espejo_deudor"
                required
                deudores={deudores}
                className={inputCls}
              />
            </div>
            <PlanCobro montoTotal={Number(monto) || null} />
            <p className="col-span-2 text-[11px] text-muted">
              Aparecerá en <span className="text-text">Por cobrar</span> a nombre de esa persona.
            </p>
          </div>
        )}

        {/* Ingreso que salda un por-cobrar */}
        {puedeCobrar && (
          <div className="col-span-2 rounded-app border border-line bg-surface-2/50 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={esCobro}
                onChange={(e) => {
                  setEsCobro(e.target.checked);
                  if (!e.target.checked) setReceivableId("");
                }}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              Es el pago de un por cobrar
            </label>
            {esCobro && (
              <div className="mt-3">
                <select
                  name="receivable_id"
                  required
                  value={receivableId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setReceivableId(id);
                    const r = receivables.find((x) => x.id === id);
                    if (r) {
                      const pend = r.installments_total
                        ? Math.max(1, r.installments_total - r.installments_paid)
                        : 1;
                      setMonto((r.amount / pend).toFixed(2));
                    }
                  }}
                  className={inputCls}
                >
                  <option value="" disabled>
                    ¿Cuál por cobrar?
                  </option>
                  {receivables.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.debtor_name} · {r.concept} — resta {mxn(r.amount)}
                    </option>
                  ))}
                </select>
                {cobro && (
                  <p className="mt-1.5 text-[11px] text-muted">
                    Máximo {mxn(cobro.amount)}
                    {cobro.installments_total
                      ? ` · mensualidad de ${mxn(
                          cobro.amount /
                            Math.max(1, cobro.installments_total - cobro.installments_paid)
                        )}`
                      : ""}
                    . Si cobras menos, queda como parcial.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {state.errors.length > 0 && (
        <ul className="mt-3 text-xs text-danger">
          {state.errors.map((e) => (
            <li key={e}>• {e}</li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50 active:scale-[0.98]"
        >
          {pending
            ? "Guardando…"
            : esCobro
              ? "Registrar cobro"
              : tipo === "inflow"
                ? "Registrar ingreso"
                : "Registrar movimiento"}
        </button>
      </div>
    </form>
  );
}
