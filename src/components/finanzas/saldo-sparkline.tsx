import { mxn } from "@/lib/finanzas/dominio";

// Gráfico de área de la proyección de saldo (SVG server-rendered, sin librería).
export default function SaldoSparkline({
  values,
  runwayIndex,
}: {
  values: number[];
  runwayIndex: number | null;
}) {
  const W = 320;
  const H = 90;
  const pad = 4;
  if (values.length < 2) return null;

  const min = Math.min(...values, 0);
  const max = Math.max(...values, 0);
  const range = max - min || 1;
  const dx = (W - pad * 2) / (values.length - 1);
  const x = (i: number) => pad + i * dx;
  const y = (v: number) => H - pad - ((v - min) / range) * (H - pad * 2);
  const zeroY = y(0);

  const line = values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(values.length - 1).toFixed(1)},${(H - pad).toFixed(1)} L${x(0).toFixed(1)},${(H - pad).toFixed(1)} Z`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-24 w-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id="saldoFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.25" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* línea del cero */}
      {min < 0 && (
        <line x1={pad} y1={zeroY} x2={W - pad} y2={zeroY} stroke="var(--border)" strokeDasharray="3 3" strokeWidth="1" />
      )}
      <path d={area} fill="url(#saldoFill)" />
      <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {runwayIndex != null && runwayIndex < values.length && (
        <circle cx={x(runwayIndex)} cy={y(values[runwayIndex])} r="3.5" fill="var(--danger)" />
      )}
      <title>{`De ${mxn(values[0])} a ${mxn(values[values.length - 1])}`}</title>
    </svg>
  );
}
