"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { ArrowDownLeft, ArrowUpRight, Link2Off, Pencil, Trash2 } from "lucide-react";
import type { Forecast, Movimiento } from "@/lib/finanzas/types";
import { mxn, todayMx } from "@/lib/finanzas/dominio";
import {
  registerActualAction,
  deleteForecastAction,
  linkActualAction,
  unlinkActualAction,
  type ForecastState,
} from "@/app/finanzas/pronosticos/actions";
import { useConfirm } from "@/components/ui/confirm";
import Modal from "@/components/ui/modal";
import PronosticoForm from "./pronostico-form";
import type { FinancialAccount } from "@/lib/finanzas/types";
import CampoMonto from "@/components/ui/campo-monto";
import { campoCls, etiquetaCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { fechaMx } from "@/lib/fechas";
import { clasesBoton } from "@/components/ui/boton";
import { Flecha } from "@/components/ui/desplegable";
import { avisar } from "@/components/ui/avisar";

const initial: ForecastState = { ok: false, errors: [] };
export default function PronosticoItem({
  forecast,
  candidates,
  accounts = [],
}: {
  forecast: Forecast;
  candidates: Movimiento[];
  /** Para elegir a qué cuenta entra/sale el real. */
  accounts?: FinancialAccount[];
}) {
  const esIngreso = forecast.event_type === "inflow";
  // Diferencia en clave de "te fue bien / te fue mal": en ingresos, recibir más
  // es positivo; en egresos, gastar menos es positivo.
  const favor = forecast.diff == null ? null : esIngreso ? forecast.diff : -forecast.diff;
  const marcarLabel = esIngreso ? "Marcar como ingreso" : "Marcar como egreso";
  const [mode, setMode] = useState<"none" | "real" | "link">("none");
  const [desvincular, setDesvincular] = useState(false);
  const [editar, setEditar] = useState(false);
  const [pending, startTransition] = useTransition();
  const [state, formAction, registering] = useActionState(registerActualAction, initial);
  const confirmar = useConfirm();
  const linked = forecast.actual_id != null;

  // Colapsar al registrar con éxito (reacción a Server Action).
  useEffect(() => {
    if (state.ok) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMode("none");
      avisar.exito("Pronóstico actualizado");
    }
  }, [state]);

  return (
    <li className={`rounded-app border border-line bg-surface px-3 py-2.5 ${pending ? "opacity-50" : ""}`}>
      <div className="flex items-center gap-3">
        <span
          className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
            esIngreso ? "bg-success/10 text-success" : "bg-danger/10 text-danger"
          }`}
        >
          {esIngreso ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{forecast.name}</div>
          <div className="truncate text-xs text-muted">
            {fechaMx(forecast.event_date)} · estimado{" "}
            <span className={esIngreso ? "text-success" : "text-danger"}>
              {esIngreso ? "+" : "−"}
              {mxn(Math.abs(forecast.forecast_amount))}
            </span>
          </div>
        </div>
        {linked ? (
          <div className="flex shrink-0 items-center gap-2">
            <div className="text-right">
              <div
                className={`font-mono text-sm font-semibold ${
                  esIngreso ? "text-success" : "text-danger"
                }`}
              >
                {esIngreso ? "+" : "−"}
                {mxn(Math.abs(forecast.actual_amount ?? 0))}
              </div>
              {favor != null && (
                <div
                  className={`text-micro font-medium ${
                    favor >= 0 ? "text-success" : "text-danger"
                  }`}
                >
                  {favor >= 0 ? "+" : "−"}
                  {mxn(Math.abs(favor))} vs estimado
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setDesvincular(true)}
              className="text-muted transition-colors hover:text-warning"
              aria-label="Desvincular"
              title="Desvincular real"
            >
              <Link2Off size={15} />
            </button>
          </div>
        ) : (
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              onClick={() => setMode("real")}
              className="rounded-app border border-accent px-2.5 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent-soft"
            >
              {marcarLabel}
            </button>
            {candidates.length > 0 && (
              <button
                type="button"
                onClick={() => setMode((m) => (m === "link" ? "none" : "link"))}
                aria-expanded={mode === "link"}
                className={clasesBoton("contorno", "accent", "sm")}
              >
                Enlazar <Flecha abierto={mode === "link"} size={11} />
              </button>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => setEditar(true)}
          className="area-toque shrink-0 text-muted transition-colors hover:text-accent"
          aria-label="Editar pronóstico"
        >
          <Pencil size={15} />
        </button>
        <button
          type="button"
          onClick={() => {
            confirmar({
              mensaje: `¿Borrar el pronóstico "${forecast.name}"?`,
              peligro: true,
              confirmLabel: "Borrar",
              onConfirm: () => startTransition(() => deleteForecastAction(forecast.id)),
            });
          }}
          className="area-toque shrink-0 text-muted transition-colors hover:text-danger"
          aria-label="Borrar"
        >
          <Trash2 size={15} />
        </button>
      </div>

      <Modal
        open={editar}
        onClose={() => setEditar(false)}
        title="Editar pronóstico"
        icon="editar"
      >
        <PronosticoForm forecast={forecast} onDone={() => setEditar(false)} />
      </Modal>

      <Modal
        open={desvincular && linked}
        onClose={() => setDesvincular(false)}
        title="Desvincular el movimiento"
      >
        <p className="text-sm text-muted">
          Este pronóstico está ligado a un movimiento ya registrado. ¿Qué hago con él?
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={() =>
              startTransition(async () => {
                await unlinkActualAction(forecast.actual_id!, true);
                setDesvincular(false);
              })
            }
            className="rounded-app border border-danger px-4 py-2 text-sm font-medium text-danger transition-colors hover:bg-danger/5"
          >
            Desvincular y borrar el movimiento
            <span className="mt-0.5 block text-micro font-normal opacity-80">
              El pronóstico vuelve a quedar pendiente, sin rastro en tus movimientos.
            </span>
          </button>
          <button
            type="button"
            onClick={() =>
              startTransition(async () => {
                await unlinkActualAction(forecast.actual_id!);
                setDesvincular(false);
              })
            }
            // A mano y no con `clasesBoton`: esto no es un botón de una línea
            // sino una opción con su explicación debajo, y el `items-center` del
            // sistema centraría el título contra el párrafo.
            className="rounded-app border border-line px-4 py-2 text-sm font-medium transition-colors hover:border-accent"
          >
            Solo desvincular
            <span className="mt-0.5 block text-micro font-normal text-muted">
              El movimiento se queda registrado; si vuelves a marcar el pronóstico se
              reutiliza ese mismo, no se duplica.
            </span>
          </button>
        </div>
      </Modal>

      <Modal
        open={mode === "real" && !linked}
        onClose={() => setMode("none")}
        title={marcarLabel}
        icon={esIngreso ? "in" : "out"}
        tone={esIngreso ? "success" : "danger"}
      >
        <form action={formAction}>
          <input type="hidden" name="forecast_id" value={forecast.id} />
          <div className="mb-3 rounded-app border border-line bg-surface-2 px-3 py-2">
            <div className="text-sm font-medium">{forecast.name}</div>
            <div className="text-xs text-muted">
              Pronosticado: {mxn(forecast.forecast_amount)} el {fechaMx(forecast.event_date)}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={etiquetaCls}>Monto real</label>
              <CampoMonto
                name="amount"
                defaultValue={forecast.forecast_amount.toFixed(2)}
                className={campoCls}
              />
            </div>
            <div>
              <label className={etiquetaCls}>Fecha del movimiento</label>
              <input name="event_date" type="date" defaultValue={todayMx()} className={campoCls} />
            </div>
            {accounts.length > 0 && (
              <div className="col-span-2">
                <label className={etiquetaCls}>
                  {esIngreso ? "¿A qué cuenta entró?" : "¿De qué cuenta salió?"}
                </label>
                <select name="account_id" defaultValue="" className={campoCls}>
                  <option value="">Sin cuenta</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <MensajeError errores={state.errors} />
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={registering}
              className={clasesBoton()}
            >
              {registering ? "Guardando…" : marcarLabel}
            </button>
          </div>
        </form>
      </Modal>

      {mode === "link" && !linked && (
        <div className="mt-2 rounded-app border border-line bg-surface-2 p-3">
          <p className="mb-2 text-xs text-muted">Enlazar a un movimiento existente:</p>
          <ul className="flex flex-col gap-1">
            {candidates.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => startTransition(() => linkActualAction(forecast.id, c.id))}
                  className="flex w-full items-center justify-between rounded-app border border-line bg-surface px-2 py-1.5 text-left text-sm hover:border-accent"
                >
                  <span className="min-w-0 truncate">
                    {fechaMx(c.event_date)} · {c.name}
                  </span>
                  <span className="ml-2 shrink-0 font-mono text-xs">{mxn(c.amount ?? 0)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}
