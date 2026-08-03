/**
 * Bloques de datos con jerarquía: una pregunta, UNA cifra que la contesta y sus
 * renglones de apoyo.
 *
 * Nace de Cuentas, donde ocho tarjetas iguales competían por la atención, y se
 * comparte para que el detalle de crédito no invente una segunda versión
 * parecida de lo mismo.
 */

import { Tarjeta } from "./paneles";

/**
 * La tirita de cifras que encabeza casi cada pantalla de finanzas: un rótulo
 * chico y su número. Estaba escrita dos veces como componente local —idéntica en
 * Flujo y en Presupuesto, salvo el tamaño— y a mano en otras cuatro pantallas.
 */
export function Kpi({
  label,
  value,
  tone = "text",
  tamano = "lg",
  mono = true,
}: {
  label: string;
  value: React.ReactNode;
  tone?: "text" | "success" | "danger";
  /** El tamaño de la cifra. Lo hereda de dónde estaba: no todas medían igual. */
  tamano?: "lg" | "md";
  /** Los números van en mono para que alineen; un mes o un conteo, no. */
  mono?: boolean;
}) {
  const toneCls =
    tone === "success" ? "text-success" : tone === "danger" ? "text-danger" : "text-text";
  return (
    <Tarjeta>
      <div className="text-xs text-muted">{label}</div>
      <div
        className={`mt-1 font-semibold ${mono ? "font-mono" : ""} ${
          tamano === "lg" ? "text-lg" : "text-base"
        } ${toneCls}`}
      >
        {value}
      </div>
    </Tarjeta>
  );
}

/** Un bloque con su pregunta arriba: "Este mes", "Balance". */
export function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <Tarjeta>
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">{titulo}</h2>
      {children}
    </Tarjeta>
  );
}

/** La cifra que contesta el bloque. Es la única grande: si hubiera dos, no
 *  habría ninguna. */
export function Cifra({
  label,
  value,
  tone = "text",
  sub,
}: {
  label: string;
  value: string;
  tone?: "text" | "success" | "danger";
  sub?: string;
}) {
  const toneCls =
    tone === "success" ? "text-success" : tone === "danger" ? "text-danger" : "text-text";
  return (
    <div className="mt-2">
      <div className="text-xs text-muted">{label}</div>
      <div className={`font-mono text-2xl font-semibold ${toneCls}`}>{value}</div>
      {sub && <div className="mt-0.5 text-micro text-muted">{sub}</div>}
    </div>
  );
}

export function Renglones({ children }: { children: React.ReactNode }) {
  return <div className="mt-3 divide-y divide-line border-t border-line">{children}</div>;
}

/** Dato de apoyo: mismo bloque, jerarquía menor. Nombre a la izquierda, cifra a
 *  la derecha, como se lee un estado de cuenta. */
export function Renglon({
  label,
  value,
  tone = "text",
  sub,
  barra,
}: {
  label: string;
  /** Nodo y no solo texto: hay cifras que llevan algo al lado —el faltante de
   *  la capacidad de ahorro— y partirlas en dos props no valía la pena. */
  value: React.ReactNode;
  tone?: "text" | "success" | "danger";
  sub?: string;
  barra?: number;
}) {
  const toneCls =
    tone === "success" ? "text-success" : tone === "danger" ? "text-danger" : "text-text";
  const pct = barra != null ? Math.min(1, Math.max(0, barra)) : null;
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <div className="min-w-0">
        <div className="text-sm">{label}</div>
        {sub && <div className="text-micro leading-snug text-muted">{sub}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {pct !== null && (
          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-2">
            <div
              className={`h-full rounded-full ${
                pct > 0.8 ? "bg-danger" : pct > 0.5 ? "bg-warning" : "bg-accent"
              }`}
              style={{ width: `${pct * 100}%` }}
            />
          </div>
        )}
        <span className={`font-mono text-sm font-semibold ${toneCls}`}>{value}</span>
      </div>
    </div>
  );
}
