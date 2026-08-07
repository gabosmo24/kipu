"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2, Users } from "lucide-react";
import { mxn } from "@/lib/finanzas/dominio";
import DeudorInput from "./deudor-input";
import CampoMonto from "@/components/ui/campo-monto";
import { campoClsSm } from "@/components/ui/campo";

/**
 * Reparte un gasto entre varias personas: pagaste el viaje de tres y cada quien
 * te debe su parte.
 *
 * **Tu parte no se captura, se calcula**: es el gasto menos lo que le tocó a
 * los demás. Un campo menos que llenar y, sobre todo, imposible de descuadrar
 * —si se pidiera aparte, nada impediría que la suma no diera—.
 *
 * Lo que sí puede pasar es que las partes de los demás **superen** el gasto.
 * Ahí no se corrige nada solo: se dice cuánto sobra y el formulario no deja
 * guardar, porque nadie puede deberte más de lo que saliste.
 *
 * Los montos viajan al servidor en campos paralelos —`reparto_nombre` y
 * `reparto_monto`, uno por persona— y `FormData.getAll` los recupera en orden.
 * Es la misma forma en que ya viajan las etiquetas de un pendiente.
 */

export type Parte = { nombre: string; monto: string };

export default function RepartoDeudores({
  total,
  deudores,
  partes,
  onPartes,
}: {
  /** El monto del gasto, en pesos. 0 mientras no se haya capturado. */
  total: number;
  /** Catálogo para autocompletar nombres. */
  deudores: string[];
  partes: Parte[];
  onPartes: (p: Parte[]) => void;
}) {
  const [tocado, setTocado] = useState(false);

  const repartido = useMemo(
    () => partes.reduce((s, p) => s + (Number(p.monto) || 0), 0),
    [partes]
  );
  const tuya = total - repartido;
  const sobra = tuya < -0.005;

  /** Divide entre los deudores más tú, en partes iguales. */
  function partesIguales() {
    const n = partes.length + 1; // +1 por ti
    if (n < 2 || total <= 0) return;
    // Se reparte en centavos para no arrastrar errores de coma flotante, y el
    // sobrante de una división impar se queda contigo: eres quien paga, así
    // que el centavo de más es tuyo y no de alguien a quien hay que cobrárselo.
    const centavos = Math.round(total * 100);
    const cada = Math.floor(centavos / n);
    onPartes(partes.map((p) => ({ ...p, monto: (cada / 100).toFixed(2) })));
    setTocado(true);
  }

  function cambiar(i: number, campo: keyof Parte, valor: string) {
    onPartes(partes.map((p, j) => (i === j ? { ...p, [campo]: valor } : p)));
    setTocado(true);
  }

  return (
    <div className="col-span-2 rounded-app border border-line bg-surface-2/50 p-3">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted">
        <Users size={13} className="text-accent" /> ¿Entre quiénes se reparte?
      </div>

      <ul className="flex flex-col gap-2">
        {partes.map((p, i) => (
          <li key={i} className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <DeudorInput
                name="reparto_nombre"
                deudores={deudores}
                defaultValue={p.nombre}
                placeholder={`Persona ${i + 1}`}
                onValor={(v) => cambiar(i, "nombre", v)}
                className={campoClsSm}
              />
            </div>
            <div className="w-32 shrink-0">
              <CampoMonto
                name="reparto_monto"
                value={p.monto}
                onValueChange={(v) => cambiar(i, "monto", v)}
                placeholder="0.00"
                className={`${campoClsSm} text-right font-mono`}
              />
            </div>
            <button
              type="button"
              onClick={() => onPartes(partes.filter((_, j) => j !== i))}
              className="area-toque shrink-0 text-muted transition-colors hover:text-danger"
              aria-label={`Quitar a ${p.nombre || `la persona ${i + 1}`}`}
            >
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onPartes([...partes, { nombre: "", monto: "" }])}
          className="flex items-center gap-1 rounded-app border border-dashed border-line px-2.5 py-1.5 text-micro text-muted transition-colors hover:border-accent hover:text-accent"
        >
          <Plus size={12} /> Agregar persona
        </button>
        {total > 0 && partes.length > 0 && (
          <button
            type="button"
            onClick={partesIguales}
            className="rounded-app border border-line px-2.5 py-1.5 text-micro text-muted transition-colors hover:border-accent hover:text-accent"
          >
            Partes iguales
          </button>
        )}
      </div>

      {/* La cuenta, siempre a la vista: es lo único que dice si el reparto está
          terminado o va a medias. */}
      {total > 0 && (
        <p
          className={`mt-2 border-t border-line pt-2 text-micro leading-snug ${
            sobra ? "text-danger" : "text-muted"
          }`}
          {...(sobra ? { role: "alert" as const } : {})}
        >
          {sobra ? (
            <>
              Las partes suman <span className="font-mono">{mxn(repartido)}</span> y el
              gasto es de <span className="font-mono">{mxn(total)}</span>: sobran{" "}
              <span className="font-mono">{mxn(-tuya)}</span>. Nadie puede deberte más
              de lo que saliste.
            </>
          ) : (
            <>
              Te deben <span className="font-mono text-text">{mxn(repartido)}</span> ·{" "}
              tu parte:{" "}
              <span className="font-mono text-text">{mxn(Math.max(0, tuya))}</span>
              {tuya > 0.005 && !tocado && partes.length === 0
                ? " — agrega a quién le toca"
                : ""}
            </>
          )}
        </p>
      )}
      {total <= 0 && (
        <p className="mt-2 border-t border-line pt-2 text-micro leading-snug text-muted">
          Captura primero el monto del gasto y aquí se reparte.
        </p>
      )}
    </div>
  );
}
