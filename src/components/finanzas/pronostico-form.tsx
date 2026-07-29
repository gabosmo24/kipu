"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { createForecastAction, type ForecastState } from "@/app/finanzas/pronosticos/actions";
import { todayMx } from "@/lib/finanzas/dominio";
import type { Forecast } from "@/lib/finanzas/types";

const initial: ForecastState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

export default function PronosticoForm({
  forecast,
  tipoFijo,
  onDone,
}: {
  /** Si viene, el formulario edita ese pronóstico. */
  forecast?: Forecast;
  /** Fija el tipo y oculta el selector (secciones de Ingresos / Egresos). */
  tipoFijo?: "outflow" | "inflow";
  onDone?: () => void;
}) {
  const editar = !!forecast;
  const [tipo, setTipo] = useState<"outflow" | "inflow">(
    forecast?.event_type ?? tipoFijo ?? "outflow"
  );
  const [state, formAction, pending] = useActionState(createForecastAction, initial);
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      if (!editar) formRef.current?.reset();
      onDone?.();
      cerrarModal();
    }
  }, [state, editar, onDone, cerrarModal]);

  return (
    <form ref={formRef} action={formAction}>
      {forecast && <input type="hidden" name="id" value={forecast.id} />}
      <input type="hidden" name="event_type" value={tipo} />
      {!tipoFijo && !editar && (
      <div className="mb-3 flex gap-2">
        <button
          type="button"
          onClick={() => setTipo("outflow")}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-app border px-3 py-2 text-sm font-medium ${
            tipo === "outflow" ? "border-danger bg-danger/10 text-danger" : "border-line text-muted"
          }`}
        >
          <ArrowUpRight size={16} /> Egreso
        </button>
        <button
          type="button"
          onClick={() => setTipo("inflow")}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-app border px-3 py-2 text-sm font-medium ${
            tipo === "inflow" ? "border-success bg-success/10 text-success" : "border-line text-muted"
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
            defaultValue={forecast?.name ?? ""}
            placeholder="Lo que esperas que pase"
            autoComplete="off"
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Monto estimado</label>
          <input
            name="amount"
            type="number"
            step="0.01"
            defaultValue={forecast ? forecast.forecast_amount.toFixed(2) : ""}
            placeholder="0.00"
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Fecha estimada</label>
          <input
            name="event_date"
            type="date"
            defaultValue={forecast?.event_date ?? todayMx()}
            className={inputCls}
          />
        </div>
      </div>
      {state.errors.length > 0 && <p className="mt-2 text-xs text-danger">{state.errors.join("; ")}</p>}
      <div className="mt-3 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Guardando…" : editar ? "Guardar cambios" : "Crear pronóstico"}
        </button>
      </div>
    </form>
  );
}
