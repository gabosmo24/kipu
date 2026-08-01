"use client";

import { useState } from "react";
import { mxn } from "@/lib/finanzas/dominio";

// Gráfico de área de la proyección de saldo (SVG a mano, sin librería).
// El SVG lleva solo la línea: las etiquetas van en HTML encima, porque el
// estirado horizontal (preserveAspectRatio="none") deformaría cualquier texto.
const W = 320;
const H = 96;
const PAD = 6;

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Monto corto para las guías del eje: 15,000 → "15k". */
function corto(n: number): string {
  const a = Math.abs(n);
  const signo = n < 0 ? "−" : "";
  if (a >= 1_000_000) return `${signo}$${(a / 1_000_000).toFixed(1)}M`;
  if (a >= 1_000) return `${signo}$${Math.round(a / 1000)}k`;
  return `${signo}$${Math.round(a)}`;
}

export default function SaldoSparkline({
  values,
  labels,
  fechas,
  runwayIndex,
}: {
  values: number[];
  /** Una etiqueta por punto; se muestran la primera y la última. */
  labels?: string[];
  /** Fecha ISO de cada punto; con ella se separan los meses y se arma el tooltip. */
  fechas?: string[];
  runwayIndex: number | null;
}) {
  const [activo, setActivo] = useState<number | null>(null);

  if (values.length < 2) return null;

  const min = Math.min(...values, 0);
  const max = Math.max(...values, 0);
  const range = max - min || 1;
  const dx = (W - PAD * 2) / (values.length - 1);
  const x = (i: number) => PAD + i * dx;
  const y = (v: number) => H - PAD - ((v - min) / range) * (H - PAD * 2);
  const zeroY = y(0);
  // Dónde queda el cero, en % de la altura: con eso se parte el color de la
  // línea (verde arriba, rojo abajo) y se coloca su etiqueta en HTML.
  const zeroPct = (zeroY / H) * 100;
  const pctX = (i: number) => (x(i) / W) * 100;

  const punto = (i: number) => `${x(i).toFixed(1)},${y(values[i]).toFixed(1)}`;
  const line = values.map((_, i) => `${i === 0 ? "M" : "L"}${punto(i)}`).join(" ");
  const area = `${line} L${x(values.length - 1).toFixed(1)},${zeroY.toFixed(1)} L${x(0).toFixed(1)},${zeroY.toFixed(1)} Z`;

  const ultimo = values.length - 1;
  const hayRunway = runwayIndex != null && runwayIndex < values.length;

  // La marca va donde la línea toca el cero, no en el punto que ya viene
  // abajo: entre un punto y el siguiente hay una semana, y ahí se veía corrida
  // respecto al cruce. Se interpola sobre el mismo segmento que se dibuja.
  const xRunway = (() => {
    if (!hayRunway) return null;
    const i = runwayIndex as number;
    const previo = values[i - 1];
    // Sin punto anterior, o si ya venía en negativo, no hay cruce que buscar.
    if (i === 0 || previo == null || previo < 0 || !(values[i] < 0)) return x(i);
    return x(i - 1) + (previo / (previo - values[i])) * dx;
  })();
  const pctDeX = (v: number) => (v / W) * 100;

  // Primer punto de cada mes: ahí va la divisoria y la etiqueta del mes.
  const cortesDeMes =
    fechas && fechas.length === values.length
      ? fechas
          .map((f, i) => ({ i, mes: f.slice(0, 7) }))
          .filter((c, k, arr) => k > 0 && c.mes !== arr[k - 1].mes)
      : [];

  const mesDe = (iso: string) => MESES[Number(iso.slice(5, 7)) - 1];

  return (
    <div>
      <div
        className="relative"
        onMouseLeave={() => setActivo(null)}
        // Se busca el punto más cercano al cursor en vez de poner un área por
        // punto: con 20+ semanas serían 20 elementos y el mismo resultado.
        onMouseMove={(e) => {
          const caja = e.currentTarget.getBoundingClientRect();
          const rel = ((e.clientX - caja.left) / caja.width) * W;
          const i = Math.round((rel - PAD) / dx);
          setActivo(Math.min(values.length - 1, Math.max(0, i)));
        }}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-24 w-full"
          preserveAspectRatio="none"
          role="img"
          aria-label={`Proyección de saldo, de ${mxn(values[0])} a ${mxn(values[ultimo])}`}
        >
          <defs>
            {/* Dos paradas en el mismo punto = corte seco justo en el cero.
                userSpaceOnUse y no el bounding box del trazo: si no, el corte
                se corre según qué tan alto sea cada path. */}
            <linearGradient id="saldoLinea" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={H}>
              <stop offset={zeroY / H} stopColor="var(--success)" />
              <stop offset={zeroY / H} stopColor="var(--danger)" />
            </linearGradient>
            <linearGradient id="saldoArea" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={H}>
              <stop offset="0" stopColor="var(--success)" stopOpacity="0.22" />
              <stop offset={zeroY / H} stopColor="var(--success)" stopOpacity="0.04" />
              <stop offset={zeroY / H} stopColor="var(--danger)" stopOpacity="0.04" />
              <stop offset="1" stopColor="var(--danger)" stopOpacity="0.22" />
            </linearGradient>
          </defs>

          {/* Guías: máximo y mínimo */}
          <line x1={PAD} y1={y(max)} x2={W - PAD} y2={y(max)} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <line x1={PAD} y1={y(min)} x2={W - PAD} y2={y(min)} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />

          {/* Divisoria al empezar cada mes */}
          {cortesDeMes.map((c) => (
            <line
              key={c.mes}
              x1={x(c.i)}
              y1={PAD}
              x2={x(c.i)}
              y2={H - PAD}
              stroke="var(--border)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}

          {min < 0 && (
            <line
              x1={PAD}
              y1={zeroY}
              x2={W - PAD}
              y2={zeroY}
              stroke="var(--muted)"
              strokeDasharray="4 3"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          )}

          <path d={area} fill="url(#saldoArea)" />
          {/* non-scaling-stroke: el grosor no se deforma al estirar el ancho. */}
          <path
            d={line}
            fill="none"
            stroke="url(#saldoLinea)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            pathLength={1}
            className="trazo-entra"
          />

          {xRunway != null && (
            <line
              x1={xRunway}
              y1={PAD}
              x2={xRunway}
              y2={H - PAD}
              stroke="var(--danger)"
              strokeDasharray="3 3"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {activo != null && (
            <line
              x1={x(activo)}
              y1={PAD}
              x2={x(activo)}
              y2={H - PAD}
              stroke="var(--muted)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>

        {/* El punto va en HTML: dentro del SVG estirado saldría como óvalo. */}
        {activo != null && (
          <span
            className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[var(--surface)]"
            style={{
              left: `${pctX(activo)}%`,
              top: `${(y(values[activo]) / H) * 100}%`,
              backgroundColor: values[activo] < 0 ? "var(--danger)" : "var(--success)",
            }}
          />
        )}

        {activo != null && (
          <div
            className={`pointer-events-none absolute z-10 whitespace-nowrap rounded-app border border-line bg-surface px-2 py-1 text-micro shadow-flotante ${
              anclaje(pctX(activo)).centrado ? "-translate-x-1/2" : ""
            }`}
            // Pegado al punto: centrado encima, salvo en los extremos, donde se
            // recarga al borde para no salirse de la tarjeta.
            style={{
              ...anclaje(pctX(activo)).estilo,
              // Encima del punto, salvo si está tan arriba que se saldría de la
              // tarjeta: ahí se voltea y cuelga por debajo.
              ...((y(values[activo]) / H) * 100 < 28
                ? { top: `calc(${(y(values[activo]) / H) * 100}% + 10px)` }
                : { bottom: `calc(${100 - (y(values[activo]) / H) * 100}% + 10px)` }),
            }}
          >
            <div className="text-muted">
              {fechas?.[activo] ? textoFecha(fechas[activo]) : labels?.[activo]}
            </div>
            <div
              className={`font-mono font-semibold ${
                values[activo] < 0 ? "text-danger" : "text-text"
              }`}
            >
              {mxn(values[activo])}
            </div>
          </div>
        )}

        {/* Etiquetas de valor, ancladas a la altura exacta de cada guía. */}
        <span
          className="pointer-events-none absolute left-0 -translate-y-1/2 bg-surface pr-1 font-mono text-micro text-muted"
          style={{ top: `${(y(max) / H) * 100}%` }}
        >
          {corto(max)}
        </span>
        <span
          className="pointer-events-none absolute left-0 -translate-y-1/2 bg-surface pr-1 font-mono text-micro text-muted"
          style={{ top: `${(y(min) / H) * 100}%` }}
        >
          {corto(min)}
        </span>
        {min < 0 && max > 0 && (
          <span
            className="pointer-events-none absolute right-0 -translate-y-1/2 bg-surface pl-1 font-mono text-micro text-muted"
            style={{ top: `${zeroPct}%` }}
          >
            0
          </span>
        )}
      </div>

      {/* Eje horizontal: el mes en que arranca cada tramo. */}
      <div className="relative mt-1 h-7 text-micro text-muted">
        <span className="absolute left-0">{labels?.[0] ?? "hoy"}</span>
        {cortesDeMes.map((c) => (
          <span
            key={c.mes}
            className="absolute -translate-x-1/2"
            // El corte del último mes cae en el borde: se clampea para que la
            // etiqueta no se salga de la tarjeta.
            style={{ left: `clamp(0.9rem, ${pctX(c.i)}%, calc(100% - 0.9rem))` }}
          >
            {mesDe(c.mes + "-01")}
          </span>
        ))}
        {xRunway != null && (
          <span
            className="absolute -translate-x-1/2 font-medium text-danger"
            // Mismo x que la línea: la etiqueta señala el cruce, no el punto.
            style={{ left: `${pctDeX(xRunway)}%`, top: "0.9rem" }}
          >
            ▲ {(runwayIndex != null ? labels?.[runwayIndex] : null) ?? "saldo negativo"}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * De qué lado se cuelga el tooltip. En medio va centrado sobre el punto; cerca
 * de un borde se ancla a ese borde, que es lo único que garantiza que no se
 * salga sin medir el ancho del texto.
 */
function anclaje(pct: number): { centrado: boolean; estilo: React.CSSProperties } {
  if (pct < 18) return { centrado: false, estilo: { left: 0 } };
  if (pct > 82) return { centrado: false, estilo: { right: 0 } };
  return { centrado: true, estilo: { left: `${pct}%` } };
}

/** "lun 17 de agosto" — lo que se lee en el tooltip. */
function textoFecha(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("es-MX", {
    weekday: "short",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}
