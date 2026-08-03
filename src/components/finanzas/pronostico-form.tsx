"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { createForecastAction, type ForecastState } from "@/app/finanzas/pronosticos/actions";
import { todayMx } from "@/lib/finanzas/dominio";
import type { Forecast } from "@/lib/finanzas/types";
import CampoMonto from "@/components/ui/campo-monto";
import { campoCls, etiquetaCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const initial: ForecastState = { ok: false, errors: [] };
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
  useAlGuardar(state, () => {
    avisar.exito(editar ? "Pronóstico actualizado" : "Pronóstico creado");
    if (!editar) formRef.current?.reset();
    onDone?.();
    cerrarModal();
  });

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
          <label className={etiquetaCls}>Concepto</label>
          <input
            maxLength={60}
            name="name"
            required
            defaultValue={forecast?.name ?? ""}
            placeholder="Lo que esperas que pase"
            autoComplete="off"
            className={campoCls}
          />
        </div>
        <div>
          <label className={etiquetaCls}>Monto estimado</label>
          <CampoMonto
            name="amount"
            defaultValue={forecast ? forecast.forecast_amount.toFixed(2) : ""}
            className={campoCls}
          />
        </div>
        <div>
          <label className={etiquetaCls}>Fecha estimada</label>
          <input
            name="event_date"
            type="date"
            defaultValue={forecast?.event_date ?? todayMx()}
            className={campoCls}
          />
        </div>
      </div>
      <MensajeError errores={state.errors} />
      <div className="mt-3 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className={clasesBoton()}
        >
          {pending ? "Guardando…" : editar ? "Guardar cambios" : "Crear pronóstico"}
        </button>
      </div>
    </form>
  );
}
