import { mxn } from "@/lib/finanzas/dominio";

// Gráfico de área de la proyección de saldo (SVG server-rendered, sin librería).
// El SVG lleva solo la línea: las etiquetas van en HTML encima, porque el
// estirado horizontal (preserveAspectRatio="none") deformaría cualquier texto.
const W = 320;
const H = 96;
const PAD = 6;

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
  runwayIndex,
}: {
  values: number[];
  /** Una etiqueta por punto; se muestran la primera y la última. */
  labels?: string[];
  runwayIndex: number | null;
}) {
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

  const punto = (i: number) => `${x(i).toFixed(1)},${y(values[i]).toFixed(1)}`;
  const line = values.map((_, i) => `${i === 0 ? "M" : "L"}${punto(i)}`).join(" ");
  const area = `${line} L${x(values.length - 1).toFixed(1)},${zeroY.toFixed(1)} L${x(0).toFixed(1)},${zeroY.toFixed(1)} Z`;

  const ultimo = values.length - 1;
  const hayRunway = runwayIndex != null && runwayIndex < values.length;

  return (
    <div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-24 w-full"
          preserveAspectRatio="none"
          role="img"
          aria-label={`Proyección de saldo, de ${mxn(values[0])} a ${mxn(values[ultimo])}`}
        >
          <defs>
            {/* Dos paradas en el mismo punto = corte seco justo en el cero. */}
            <linearGradient id="saldoLinea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--success)" />
              <stop offset={`${zeroPct}%`} stopColor="var(--success)" />
              <stop offset={`${zeroPct}%`} stopColor="var(--danger)" />
              <stop offset="100%" stopColor="var(--danger)" />
            </linearGradient>
            <linearGradient id="saldoArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--success)" stopOpacity="0.22" />
              <stop offset={`${zeroPct}%`} stopColor="var(--success)" stopOpacity="0.04" />
              <stop offset={`${zeroPct}%`} stopColor="var(--danger)" stopOpacity="0.04" />
              <stop offset="100%" stopColor="var(--danger)" stopOpacity="0.22" />
            </linearGradient>
          </defs>

          {/* Guías: máximo, cero y mínimo */}
          <line x1={PAD} y1={y(max)} x2={W - PAD} y2={y(max)} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <line x1={PAD} y1={y(min)} x2={W - PAD} y2={y(min)} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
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
          />

          {hayRunway && (
            <line
              x1={x(runwayIndex)}
              y1={PAD}
              x2={x(runwayIndex)}
              y2={H - PAD}
              stroke="var(--danger)"
              strokeDasharray="3 3"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>

        {/* Etiquetas de valor, ancladas a la altura exacta de cada guía. */}
        <span
          className="pointer-events-none absolute left-0 -translate-y-1/2 bg-surface pr-1 font-mono text-[10px] text-muted"
          style={{ top: `${(y(max) / H) * 100}%` }}
        >
          {corto(max)}
        </span>
        <span
          className="pointer-events-none absolute left-0 -translate-y-1/2 bg-surface pr-1 font-mono text-[10px] text-muted"
          style={{ top: `${(y(min) / H) * 100}%` }}
        >
          {corto(min)}
        </span>
        {min < 0 && max > 0 && (
          <span
            className="pointer-events-none absolute right-0 -translate-y-1/2 bg-surface pl-1 font-mono text-[10px] text-muted"
            style={{ top: `${zeroPct}%` }}
          >
            0
          </span>
        )}
      </div>

      {/* Eje horizontal: de cuándo a cuándo va la proyección. */}
      {labels && labels.length === values.length && (
        <div className="mt-1 flex items-center justify-between text-[10px] text-muted">
          <span>{labels[0]}</span>
          {hayRunway && <span className="text-danger">▼ {labels[runwayIndex]}</span>}
          <span>{labels[ultimo]}</span>
        </div>
      )}
    </div>
  );
}
