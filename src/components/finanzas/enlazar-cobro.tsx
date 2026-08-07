"use client";

import { useState, useTransition } from "react";
import { Link2 } from "lucide-react";
import {
  enlazarEgresoConCobroAction,
  enlazarIngresoConCobroAction,
} from "@/app/finanzas/cobrar/actions";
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
  /** Cuánto del gasto no está repartido todavía entre deudas. */
  hueco: number;
  /** Cuántas personas ya deben algo de ese gasto. */
  deudores: number;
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
  actual,
  onDone,
}: {
  /** Candidatos, cuando se elige el egreso (viniendo desde Por cobrar). */
  egresos?: EgresoSuelto[];
  /** Candidatos, cuando se elige el por-cobrar (viniendo desde Egresos). */
  cobros?: CobroSuelto[];
  /**
   * El lado que ya está decidido: el otro es el que se elige.
   *
   * `ingresoId` es el caso de un abono adelantado: el dinero entró antes de que
   * la deuda existiera, así que en vez de nacer el enlace se le cuelga después.
   */
  fijo: { egresoId: string } | { cobroId: string } | { ingresoId: string };
  /** Nombre del egreso al que ya está enlazado, si se está cambiando. */
  actual?: string | null;
  onDone?: () => void;
}) {
  const [elegido, setElegido] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const eligeEgreso = "cobroId" in fijo;
  const esAbono = "ingresoId" in fijo;
  const opciones = eligeEgreso ? (egresos ?? []) : (cobros ?? []);
  // Cuánto le cabe al gasto elegido, para decirlo antes de intentar guardar y
  // no después con un rechazo.
  const elegidoInfo = eligeEgreso ? (egresos ?? []).find((e) => e.id === elegido) : null;

  if (opciones.length === 0) {
    return (
      <p className="text-sm text-muted">
        {eligeEgreso
          ? "No hay egresos con espacio para enlazar. Los que ya están repartidos del todo no aparecen aquí."
          : esAbono
            ? "No hay deudas abiertas a las que colgarle este ingreso."
            : "No hay por-cobrar sin egreso. Los que ya tienen uno no aparecen aquí."}
      </p>
    );
  }

  function enlazar() {
    if (!elegido) return;
    startTransition(async () => {
      // Un abono no enlaza gasto con deuda: cuelga un ingreso YA registrado de
      // la deuda y la baja. Es otra acción, aunque el selector se vea igual.
      const res = esAbono
        ? await enlazarIngresoConCobroAction((fijo as { ingresoId: string }).ingresoId, elegido)
        : await enlazarEgresoConCobroAction(
            eligeEgreso ? elegido : (fijo as { egresoId: string }).egresoId,
            eligeEgreso ? (fijo as { cobroId: string }).cobroId : elegido
          );
      if (res.ok) {
        avisar.exito(esAbono ? "Contado como abono" : "Quedaron enlazados");
        onDone?.();
      } else setError(res.errors.join("; "));
    });
  }

  return (
    <div>
      <Campo
        label={
          eligeEgreso
            ? "¿Cuál egreso fue?"
            : esAbono
              ? "¿De qué deuda es este dinero?"
              : "¿Cuál por-cobrar es?"
        }
      >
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
                  {/* Con el gasto ya repartido a medias, lo que importa no es
                      cuánto costó sino cuánto le cabe todavía. */}
                  {e.deudores > 0 ? ` · quedan ${mxn(e.hueco)}` : ""}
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

      {elegidoInfo && (
        <p className="mt-2 text-micro leading-snug text-muted">
          {elegidoInfo.deudores > 0 ? (
            <>
              De ese gasto ya hay{" "}
              <span className="font-mono">{mxn(elegidoInfo.monto - elegidoInfo.hueco)}</span>{" "}
              repartidos entre {elegidoInfo.deudores}{" "}
              {elegidoInfo.deudores === 1 ? "persona" : "personas"}: le caben{" "}
              <span className="font-mono text-text">{mxn(elegidoInfo.hueco)}</span> más.
            </>
          ) : (
            <>
              Ese gasto todavía no lo debe nadie: le cabe hasta{" "}
              <span className="font-mono text-text">{mxn(elegidoInfo.hueco)}</span>.
            </>
          )}
        </p>
      )}

      <p className="mt-2 text-micro leading-snug text-muted">
        {esAbono ? (
          <>
            Este ingreso se contará como un abono: la deuda bajará esa cantidad.
            El movimiento se queda donde está, solo deja de estar suelto.
          </>
        ) : actual ? (
          <>
            Ahora cuelga de <span className="text-text">“{actual}”</span>; al guardar
            pasará al que elijas. El otro gasto se queda registrado.
          </>
        ) : (
          <>
            Se marcará como <span className="text-text">Adeudo</span> y quedarán
            ligados: de ahí en adelante, editar el egreso actualiza también el
            por-cobrar.
          </>
        )}
      </p>

      <MensajeError errores={error} />

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={enlazar}
          disabled={pending || !elegido}
          className={clasesBoton()}
        >
          <Link2 size={15} />{" "}
          {pending ? "Enlazando…" : esAbono ? "Contar como abono" : actual ? "Cambiar" : "Enlazar"}
        </button>
      </div>
    </div>
  );
}
