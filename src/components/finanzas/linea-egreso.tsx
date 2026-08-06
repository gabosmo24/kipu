"use client";

import Link from "next/link";
import { AlertTriangle, ArrowUpRight, Link2Off, Pencil } from "lucide-react";
import type { Receivable } from "@/lib/finanzas/types";
import { mxn } from "@/lib/finanzas/dominio";
import { fechaMx } from "@/lib/fechas";

/**
 * De qué gasto salió esta deuda y qué parte de él representa.
 *
 * Que los dos números no cuadren **no es un error**: un gasto de $2,000 puede
 * repartirse entre cuatro personas, y también puedes haber pagado $2,000 de los
 * cuales solo $500 son de alguien más. Por eso la línea informa en vez de
 * corregir: dice cuánto cubre esta deuda del gasto y, si hay más gente, cuánto
 * queda sin repartir.
 *
 * Lo único que sí está mal es que las deudas sumen **más** que el gasto: eso
 * diría que te deben más dinero del que saliste. No se puede llegar ahí
 * enlazando —la acción lo rechaza—, pero sí bajándole el monto al gasto
 * después, y entonces esta línea lo señala.
 */
export default function LineaEgreso({
  origen,
  /** Lo que se debía originalmente en ESTA deuda: lo que falta más lo cobrado. */
  totalDeuda,
  onDesenlazar,
  onCambiar,
}: {
  origen: NonNullable<Receivable["origen"]>;
  totalDeuda: number;
  onDesenlazar?: () => void;
  onCambiar?: () => void;
}) {
  const { monto: gasto, cubierto, deudores } = origen;
  // Redondeo al entero: "cubre el 33.33%" no ayuda a nadie, y con centavos
  // sueltos un reparto exacto salía como 99.99%.
  const pct = gasto > 0 ? Math.round((totalDeuda / gasto) * 100) : 0;
  const sinRepartir = gasto - cubierto;
  const sobrepasado = cubierto > gasto + 0.005;
  const compartido = deudores > 1;

  return (
    <div className="mt-2 flex flex-col gap-1">
      <div className="group/eg flex items-center gap-1.5 text-micro text-muted">
        <ArrowUpRight size={11} className="shrink-0" />
        <Link
          href="/finanzas/egresos"
          className="min-w-0 truncate transition-colors hover:text-accent"
        >
          Del egreso “{origen.nombre}” · {fechaMx(origen.fecha)}
        </Link>
        {/* Los dos botones aparecen al pasar el ratón, como el resto de las
            acciones de fila; con teclado salen al enfocarlos. */}
        {onCambiar && (
          <button
            type="button"
            onClick={onCambiar}
            className="shrink-0 p-0.5 opacity-0 transition-opacity hover:text-accent focus-visible:opacity-100 group-hover/eg:opacity-100"
            aria-label="Cambiar el egreso enlazado"
            title="Cambiar el egreso"
          >
            <Pencil size={11} />
          </button>
        )}
        {onDesenlazar && (
          <button
            type="button"
            onClick={onDesenlazar}
            className="shrink-0 p-0.5 opacity-0 transition-opacity hover:text-warning focus-visible:opacity-100 group-hover/eg:opacity-100"
            aria-label="Desvincular del egreso"
            title="Desvincular"
          >
            <Link2Off size={11} />
          </button>
        )}
      </div>

      {/* La cuenta, en palabras. Se dice siempre —cuadre o no— porque saber que
          esta deuda ES el gasto completo vale tanto como saber que es un
          pedazo. */}
      <p className="pl-4 text-micro leading-snug text-muted">
        {pct >= 100 && !compartido ? (
          <>
            Cubre el gasto completo:{" "}
            <span className="font-mono text-text">{mxn(totalDeuda)}</span>
          </>
        ) : (
          <>
            Cubre <span className="font-mono text-text">{mxn(totalDeuda)}</span> de{" "}
            <span className="font-mono">{mxn(gasto)}</span> ·{" "}
            <span className="text-text">{pct}%</span> del gasto
          </>
        )}
        {compartido && (
          <>
            {" · "}
            repartido entre {deudores} personas
          </>
        )}
      </p>

      {/* Lo que nadie debe todavía: sale del gasto y se queda como gasto tuyo.
          Solo con reparto: en una deuda sola, "faltan $X" se leería como si
          hubiera algo pendiente de capturar cuando lo normal es que ese resto
          sea tuyo. */}
      {compartido && sinRepartir > 0.005 && !sobrepasado && (
        <p className="pl-4 text-micro leading-snug text-muted">
          Quedan <span className="font-mono">{mxn(sinRepartir)}</span> sin repartir: por
          ahora corren por tu cuenta.
        </p>
      )}

      {sobrepasado && (
        <p
          role="alert"
          className="ml-4 flex items-start gap-1.5 rounded-app bg-danger/10 px-2 py-1.5 text-micro leading-snug text-danger"
        >
          <AlertTriangle size={12} className="mt-0.5 shrink-0" />
          <span>
            Las deudas de este gasto suman{" "}
            <span className="font-mono">{mxn(cubierto)}</span> y el gasto fue de{" "}
            <span className="font-mono">{mxn(gasto)}</span>. Te estarían debiendo más
            de lo que salió: baja alguna o sube el monto del egreso.
          </span>
        </p>
      )}
    </div>
  );
}
