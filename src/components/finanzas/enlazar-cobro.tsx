"use client";

import { useState, useTransition } from "react";
import { Link2 } from "lucide-react";
import { enlazarEgresoConCobroAction } from "@/app/finanzas/cobrar/actions";
import { mxn } from "@/lib/finanzas/dominio";
import { fechaMx } from "@/lib/fechas";
import Campo, { campoClsSm } from "@/components/ui/campo";
import { clasesBoton } from "@/components/ui/boton";
import { MensajeError } from "@/components/ui/paneles";
import { avisar } from "@/components/ui/avisar";

export type EgresoSuelto = {
  id: string;
  fecha: string;
  nombre: string;
  monto: number;
  cuenta: string | null;
};
export type CobroSuelto = { id: string; deudor: string; concepto: string; monto: number };

/**
 * Enlaza un egreso y un por-cobrar que YA existen.
 *
 * Es una sola pieza para los dos sentidos —desde el gasto eligiendo la deuda, o
 * desde la deuda eligiendo el gasto— porque por debajo es la misma operación:
 * poner el `receivable_id` que faltaba. Tenerlo dos veces habría sido dos
 * formularios que se despegan al primer cambio.
 *
 * No copia datos de uno al otro: los deja siendo un solo hecho con dos caras.
 * De ahí en adelante, editar el egreso arrastra al por-cobrar, igual que si
 * hubieran nacido juntos.
 */
export default function EnlazarCobro({
  egresos,
  cobros,
  fijo,
  onDone,
}: {
  /** Candidatos, cuando se elige el egreso (viniendo desde Por cobrar). */
  egresos?: EgresoSuelto[];
  /** Candidatos, cuando se elige el por-cobrar (viniendo desde Egresos). */
  cobros?: CobroSuelto[];
  /** El lado que ya está decidido: el otro es el que se elige. */
  fijo: { egresoId: string } | { cobroId: string };
  onDone?: () => void;
}) {
  const [elegido, setElegido] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const eligeEgreso = "cobroId" in fijo;
  const opciones = eligeEgreso ? (egresos ?? []) : (cobros ?? []);

  if (opciones.length === 0) {
    return (
      <p className="text-sm text-muted">
        {eligeEgreso
          ? "No hay egresos sueltos para enlazar. Los que ya tienen un por-cobrar no aparecen aquí."
          : "No hay por-cobrar sin egreso. Los que ya tienen uno no aparecen aquí."}
      </p>
    );
  }

  function enlazar() {
    if (!elegido) return;
    const eventId = eligeEgreso ? elegido : (fijo as { egresoId: string }).egresoId;
    const cobroId = eligeEgreso ? (fijo as { cobroId: string }).cobroId : elegido;
    startTransition(async () => {
      const res = await enlazarEgresoConCobroAction(eventId, cobroId);
      if (res.ok) {
        avisar.exito("Quedaron enlazados");
        onDone?.();
      } else setError(res.errors.join("; "));
    });
  }

  return (
    <div>
      <Campo label={eligeEgreso ? "¿Cuál egreso fue?" : "¿Cuál por-cobrar es?"}>
        <select
          value={elegido}
          onChange={(e) => setElegido(e.target.value)}
          className={campoClsSm}
        >
          <option value="">Elige…</option>
          {eligeEgreso
            ? (egresos ?? []).map((e) => (
                <option key={e.id} value={e.id}>
                  {fechaMx(e.fecha)} · {e.nombre} · {mxn(e.monto)}
                  {e.cuenta ? ` · ${e.cuenta}` : ""}
                </option>
              ))
            : (cobros ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.deudor} · {c.concepto} · {mxn(c.monto)}
                </option>
              ))}
        </select>
      </Campo>

      <p className="mt-2 text-micro leading-snug text-muted">
        Se marcará como <span className="text-text">Adeudo</span> y quedarán
        ligados: de ahí en adelante, editar el egreso actualiza también el
        por-cobrar.
      </p>

      <MensajeError errores={error} />

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={enlazar}
          disabled={pending || !elegido}
          className={clasesBoton()}
        >
          <Link2 size={15} /> {pending ? "Enlazando…" : "Enlazar"}
        </button>
      </div>
    </div>
  );
}
