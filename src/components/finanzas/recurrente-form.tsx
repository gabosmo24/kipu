"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useRef, useState } from "react";
import {
  saveRecurringAction,
  type RecurringState,
} from "@/app/finanzas/recurrentes/actions";
import CategoriaSelect from "./categoria-select";
import type { FinancialAccount, RecurringItem } from "@/lib/finanzas/types";
import { esActivo, KIND_LABEL } from "@/lib/finanzas/dominio";
import CampoMonto from "@/components/ui/campo-monto";
import { campoCls, etiquetaCls } from "@/components/ui/campo";
import { clasesBoton } from "@/components/ui/boton";
import { Segmentado, clasesSegmento } from "@/components/ui/segmentado";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const initial: RecurringState = { ok: false, errors: [] };
export default function RecurrenteForm({
  item,
  flowFijo,
  accounts = [],
  onDone,
}: {
  /** Si viene, el formulario edita ese recurrente. */
  item?: RecurringItem;
  /** Fija ingreso/egreso y oculta el selector. */
  flowFijo?: "outflow" | "inflow";
  /** Cuentas para la forma de pago / cuenta destino. */
  accounts?: FinancialAccount[];
  onDone?: () => void;
}) {
  const [flow, setFlow] = useState<"outflow" | "inflow">(item?.flow ?? flowFijo ?? "outflow");
  const [cadence, setCadence] = useState<"monthly" | "biweekly">(item?.cadence ?? "monthly");
  const [state, formAction, pending] = useActionState(saveRecurringAction, initial);
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);

  useAlGuardar(state, () => {
    avisar.exito("Recurrente guardado");
    formRef.current?.reset();
    onDone?.();
    cerrarModal();
  });

  // Egreso: de dónde sale (débito, efectivo o tarjeta). Ingreso: a dónde entra.
  const cuentas = accounts.filter((a) =>
    flow === "inflow" ? esActivo(a.kind) : esActivo(a.kind) || a.kind === "credit_card"
  );

  return (
    <form ref={formRef} action={formAction}>
      {item && <input type="hidden" name="id" value={item.id} />}
      <input type="hidden" name="flow" value={flow} />
      <input type="hidden" name="cadence" value={cadence} />

      <div className={`mb-3 grid gap-2 ${flowFijo ? "grid-cols-1" : "grid-cols-2"}`}>
        {!flowFijo && (
        <Segmentado>
          {(["outflow", "inflow"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFlow(f)}
              className={clasesSegmento(flow === f, { tamano: "sm", lleno: true })}
            >
              {f === "outflow" ? "Egreso" : "Ingreso"}
            </button>
          ))}
        </Segmentado>
        )}
        <Segmentado>
          {(["monthly", "biweekly"] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCadence(c)}
              className={clasesSegmento(cadence === c, { tamano: "sm", lleno: true })}
            >
              {c === "monthly" ? "Mensual" : "Quincenal"}
            </button>
          ))}
        </Segmentado>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className={etiquetaCls}>Nombre</label>
          <input
            maxLength={60}
            name="name"
            required
            defaultValue={item?.name ?? ""}
            placeholder="Ej. Internet, Renta…"
            autoComplete="off"
            className={campoCls}
          />
        </div>
        <div>
          <label className={etiquetaCls}>Monto</label>
          <CampoMonto
            name="amount"
            defaultValue={item ? item.amount.toFixed(2) : ""}
            className={campoCls}
          />
        </div>
        <div>
          <label className={etiquetaCls}>Categoría</label>
        <CategoriaSelect
          key={flow}
          tone={flow === "inflow" ? "in" : "out"}
          defaultValue={item?.category ?? ""}
          placeholder="Categoría"
        />
        </div>
        {cuentas.length > 0 && (
          <div className="col-span-2">
            <label className={etiquetaCls}>
              {flow === "inflow" ? "¿A qué cuenta entra?" : "Forma de pago"}
            </label>
            <select
              name="account_id"
              defaultValue={item?.account_id ?? ""}
              className={campoCls}
            >
              <option value="">Sin especificar</option>
              {cuentas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {KIND_LABEL[a.kind] ?? a.kind}
                </option>
              ))}
            </select>
            <p className="mt-1 text-micro text-muted">
              {flow === "inflow"
                ? "Sirve para llevar el control de esa cuenta."
                : "Si va en tarjeta, se refleja en el gasto de esa tarjeta."}
            </p>
          </div>
        )}
        <div>
          <label className={etiquetaCls}>Día del mes</label>
          <input
            name="day_of_month"
            type="number"
            min="1"
            max="31"
            defaultValue={item?.day_of_month ?? ""}
            className={campoCls}
          />
        </div>
        {cadence === "biweekly" && (
          <div>
            <label className={etiquetaCls}>Segundo día</label>
            <input
              name="day_of_month_2"
              type="number"
              min="1"
              max="31"
              defaultValue={item?.day_of_month_2 ?? ""}
              className={campoCls}
            />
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
          className={clasesBoton()}
        >
          {pending ? "Guardando…" : item ? "Guardar cambios" : "Agregar recurrente"}
        </button>
      </div>
    </form>
  );
}
