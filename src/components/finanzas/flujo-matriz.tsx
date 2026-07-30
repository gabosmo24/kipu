"use client";

import { Fragment, useMemo, useState } from "react";
import type { CashflowMatrix, MatrixWeek } from "@/lib/finanzas/types";
import { GRUPOS, type Grupo } from "@/lib/finanzas/dominio";

const GRUPO_ORDER: Grupo[] = ["ingresos", "fijos", "variables", "espejo", "otros"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

type Gran = "w" | "m";

type Col = {
  key: string;
  label: string;
  sub: string;
  now: boolean;
  weeks: MatrixWeek[];
  entradas: number;
  salidas: number;
  neto: number;
  saldo_final: number;
};

// Monto compacto para celdas densas (25,000 -> "25k").
function compact(n: number): string {
  const a = Math.abs(n);
  if (a < 1) return "·";
  if (a >= 1000)
    return (n / 1000).toLocaleString("es-MX", { maximumFractionDigits: 1 }) + "k";
  return Math.round(n).toLocaleString("es-MX");
}

function buildCols(m: CashflowMatrix, gran: Gran): Col[] {
  const groups: Array<{ key: string; label: string; sub: string; weeks: MatrixWeek[] }> = [];
  if (gran === "w") {
    for (const w of m.weeks)
      groups.push({ key: w.start, label: `S${w.index + 1}`, sub: w.label, weeks: [w] });
  } else {
    for (const w of m.weeks) {
      const y = Number(w.start.slice(0, 4));
      const mo = Number(w.start.slice(5, 7)) - 1;
      const key = `${y}-${mo}`;
      const prev = groups[groups.length - 1];
      if (prev && prev.key === key) {
        prev.weeks.push(w);
        continue;
      }
      groups.push({ key, label: `${MESES[mo]} '${String(y).slice(2)}`, sub: "", weeks: [w] });
    }
  }
  return groups.map((g) => {
    const last = g.weeks[g.weeks.length - 1];
    return {
      key: g.key,
      label: g.label,
      sub: gran === "m" ? `${g.weeks.length} sem` : g.sub,
      now: g.weeks[0].index === 0,
      weeks: g.weeks,
      entradas: g.weeks.reduce((s, w) => s + w.entradas, 0),
      salidas: g.weeks.reduce((s, w) => s + w.salidas, 0),
      neto: g.weeks.reduce((s, w) => s + w.neto, 0),
      saldo_final: last.saldo_final,
    };
  });
}

// Alto del mini-gráfico, en unidades del viewBox de cada celda. Va a la par
// del `h-12` del SVG: 1 unidad = 1 píxel, así el punto no sale ovalado.
const CHART_H = 48;

/**
 * Escala compartida del saldo. Cada columna dibuja su propio SVG (así queda
 * pegado a su celda), pero todos usan la misma `y`, y cada tramo empieza y
 * termina en el promedio con su vecino: por eso la línea se ve corrida y sin
 * escalones entre columna y columna.
 */
function escalaSaldo(cols: Col[]) {
  const valores = cols.map((c) => c.saldo_final);
  const max = Math.max(0, ...valores);
  const min = Math.min(0, ...valores);
  const rango = max - min || 1;
  const pad = 4;
  const y = (v: number) => CHART_H - pad - ((v - min) / rango) * (CHART_H - pad * 2);
  return { y, cero: y(0), hayNegativos: min < 0 };
}

/**
 * Dónde cruza el cero el tramo que dibuja esta celda, en coordenadas del
 * viewBox (0 a 100). Se interpola sobre los mismos dos segmentos que se pintan,
 * así que la marca cae justo donde la línea toca el cero, no al inicio de la
 * columna.
 */
function crucesDelCero(izq: number, centro: number, der: number) {
  const salida: Array<{ x: number; aPositivo: boolean }> = [];
  const tramo = (x1: number, v1: number, x2: number, v2: number) => {
    const negativo = (v: number) => v < 0;
    if (negativo(v1) === negativo(v2)) return;
    const t = v1 / (v1 - v2); // proporción del tramo en la que vale 0
    salida.push({ x: x1 + t * (x2 - x1), aPositivo: !negativo(v2) });
  };
  tramo(0, izq, 50, centro);
  tramo(50, centro, 100, der);
  return salida;
}

export default function FlujoMatriz({ matrix }: { matrix: CashflowMatrix }) {
  const [gran, setGran] = useState<Gran>("w");
  const cols = useMemo(() => buildCols(matrix, gran), [matrix, gran]);
  const escala = useMemo(() => escalaSaldo(cols), [cols]);

  // Monto (con signo) por (semana, categoría).
  const perWeekCat = useMemo(() => {
    const map = new Map<number, Map<string, number>>();
    for (const w of matrix.weeks) {
      const cm = new Map<string, number>();
      for (const c of w.cells) {
        const v = c.tone === "in" ? c.amount : -c.amount;
        cm.set(c.category, (cm.get(c.category) ?? 0) + v);
      }
      map.set(w.index, cm);
    }
    return map;
  }, [matrix]);

  const colCat = (col: Col, cat: string) =>
    col.weeks.reduce((s, w) => s + (perWeekCat.get(w.index)?.get(cat) ?? 0), 0);

  const cats = matrix.categorias_activas;
  const grupos = GRUPO_ORDER.map((g) => ({
    grupo: g,
    cats: cats.filter((c) => c.grupo === g),
  })).filter((x) => x.cats.length > 0);

  const stickyCol = "sticky left-0 z-10 bg-surface";
  // Ancho suficiente para que "31 ago–6 sep" quepa en un renglón.
  const cellW = "min-w-[104px] px-2.5 py-1.5 text-right font-mono text-xs";

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <div className="flex gap-1 rounded-app bg-surface-2 p-1">
          {(["w", "m"] as Gran[]).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGran(g)}
              className={`rounded-[6px] px-3 py-1 text-sm font-medium transition-colors ${
                gran === g ? "bg-surface text-text shadow-sm" : "text-muted"
              }`}
            >
              {g === "w" ? "Semanas" : "Meses"}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted">Desliza horizontalmente →</span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-max border-collapse text-sm">
          <thead>
            <tr className="border-b border-line bg-surface-2">
              <th className={`${stickyCol} bg-surface-2 px-3 py-2 text-left text-xs font-semibold text-muted`}>
                Categoría
              </th>
              {cols.map((c) => (
                <th
                  key={c.key}
                  className={`min-w-[104px] px-2.5 py-2 text-right ${c.now ? "bg-accent-soft" : ""}`}
                >
                  <div className={`text-xs font-semibold ${c.now ? "text-accent" : "text-text"}`}>{c.label}</div>
                  {c.sub && (
                    <div className="whitespace-nowrap text-[10px] font-normal text-muted">
                      {c.sub}
                    </div>
                  )}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {grupos.map(({ grupo, cats: gcats }) => (
              <Fragment key={grupo}>
                <tr className="bg-surface-2/50">
                  <td className={`${stickyCol} bg-surface px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted`}>
                    {GRUPOS[grupo]}
                  </td>
                  <td colSpan={cols.length} />
                </tr>
                {gcats.map((cat) => (
                  <tr key={cat.key} className="border-b border-line/50 last:border-0">
                    <td className={`${stickyCol} px-3 py-1.5 text-xs`}>{cat.label}</td>
                    {cols.map((c) => {
                      const v = colCat(c, cat.key);
                      return (
                        <td
                          key={c.key}
                          title={v !== 0 ? v.toLocaleString("es-MX") : undefined}
                          className={`${cellW} ${c.now ? "bg-accent-soft/40" : ""} ${
                            v > 0 ? "text-success" : v < 0 ? "text-danger" : "text-muted/50"
                          }`}
                        >
                          {v === 0 ? "·" : `${v > 0 ? "+" : "−"}${compact(Math.abs(v))}`}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>

          <tfoot className="border-t-2 border-line">
            <tr className="border-b border-line/50">
              <td className={`${stickyCol} px-3 py-1.5 text-xs font-medium text-success`}>Entradas</td>
              {cols.map((c) => (
                <td key={c.key} className={`${cellW} text-success ${c.now ? "bg-accent-soft/40" : ""}`}>
                  {c.entradas > 0 ? compact(c.entradas) : "·"}
                </td>
              ))}
            </tr>
            <tr className="border-b border-line/50">
              <td className={`${stickyCol} px-3 py-1.5 text-xs font-medium text-danger`}>Salidas</td>
              {cols.map((c) => (
                <td key={c.key} className={`${cellW} text-danger ${c.now ? "bg-accent-soft/40" : ""}`}>
                  {c.salidas > 0 ? compact(c.salidas) : "·"}
                </td>
              ))}
            </tr>
            <tr className="border-b border-line/50">
              <td className={`${stickyCol} px-3 py-1.5 text-xs font-semibold`}>Neto</td>
              {cols.map((c) => (
                <td
                  key={c.key}
                  className={`${cellW} font-semibold ${c.now ? "bg-accent-soft/40" : ""} ${
                    c.neto >= 0 ? "text-success" : "text-danger"
                  }`}
                >
                  {`${c.neto >= 0 ? "+" : "−"}${compact(Math.abs(c.neto))}`}
                </td>
              ))}
            </tr>
            <tr>
              <td className={`${stickyCol} px-3 py-1.5 text-xs font-semibold`}>Saldo</td>
              {cols.map((c) => (
                <td
                  key={c.key}
                  title={c.saldo_final.toLocaleString("es-MX")}
                  className={`${cellW} font-semibold ${c.now ? "bg-accent-soft/40" : ""} ${
                    c.saldo_final < 0 ? "text-danger" : "text-text"
                  }`}
                >
                  {compact(c.saldo_final)}
                </td>
              ))}
            </tr>
            {/* El saldo como línea corrida: se ve en qué punto cruza el cero. */}
            <tr className="border-t border-line/50">
              <td className={`${stickyCol} px-3 pb-1.5 pt-3 text-[11px] text-muted`}>
                Tendencia
              </td>
              {cols.map((c, i) => {
                const v = c.saldo_final;
                // El borde de la celda vale el promedio con la vecina: así el
                // tramo de esta columna y el de la de al lado empatan exacto.
                const izq = i === 0 ? v : (cols[i - 1].saldo_final + v) / 2;
                const der = i === cols.length - 1 ? v : (cols[i + 1].saldo_final + v) / 2;
                const [yi, yv, yd] = [escala.y(izq), escala.y(v), escala.y(der)];
                const linea = `M0,${yi.toFixed(1)} L50,${yv.toFixed(1)} L100,${yd.toFixed(1)}`;
                const cruces = crucesDelCero(izq, v, der);
                return (
                  <td
                    key={c.key}
                    title={`${c.label}: ${v.toLocaleString("es-MX")}`}
                    className={`px-0 pb-0 pt-3 ${c.now ? "bg-accent-soft/40" : ""}`}
                  >
                    <svg
                      viewBox={`0 0 100 ${CHART_H}`}
                      preserveAspectRatio="none"
                      className="block h-12 w-full"
                      aria-hidden
                    >
                      {/* El color va por ALTURA, no por columna: dos paradas en
                          el mismo punto cortan justo en el cero, así el tramo
                          que todavía va arriba se ve verde aunque la columna
                          cierre en negativo. userSpaceOnUse para que el corte
                          no dependa del alto de cada trazo. */}
                      <defs>
                        <linearGradient
                          id={`flujoLinea-${i}`}
                          gradientUnits="userSpaceOnUse"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2={CHART_H}
                        >
                          <stop offset={escala.cero / CHART_H} stopColor="var(--success)" />
                          <stop offset={escala.cero / CHART_H} stopColor="var(--danger)" />
                        </linearGradient>
                        <linearGradient
                          id={`flujoArea-${i}`}
                          gradientUnits="userSpaceOnUse"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2={CHART_H}
                        >
                          <stop offset="0" stopColor="var(--success)" stopOpacity="0.18" />
                          <stop
                            offset={escala.cero / CHART_H}
                            stopColor="var(--success)"
                            stopOpacity="0.04"
                          />
                          <stop
                            offset={escala.cero / CHART_H}
                            stopColor="var(--danger)"
                            stopOpacity="0.04"
                          />
                          <stop offset="1" stopColor="var(--danger)" stopOpacity="0.18" />
                        </linearGradient>
                      </defs>

                      <path
                        d={`${linea} L100,${escala.cero.toFixed(1)} L0,${escala.cero.toFixed(1)} Z`}
                        fill={`url(#flujoArea-${i})`}
                      />
                      {escala.hayNegativos && (
                        <line
                          x1="0"
                          y1={escala.cero}
                          x2="100"
                          y2={escala.cero}
                          stroke="var(--muted)"
                          strokeDasharray="4 3"
                          strokeWidth="1"
                          vectorEffect="non-scaling-stroke"
                        />
                      )}
                      <path
                        d={linea}
                        fill="none"
                        stroke={`url(#flujoLinea-${i})`}
                        strokeWidth="2"
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                      />
                      <circle cx="50" cy={yv} r="2" fill={v < 0 ? "var(--danger)" : "var(--success)"} />

                      {/* Punto de quiebre: rojo al pasar a negativo, verde al
                          volver a positivo. */}
                      {cruces.map((cr, k) => (
                        <line
                          key={k}
                          x1={cr.x}
                          y1="0"
                          x2={cr.x}
                          y2={CHART_H}
                          stroke={cr.aPositivo ? "var(--success)" : "var(--danger)"}
                          strokeWidth="1.5"
                          vectorEffect="non-scaling-stroke"
                        />
                      ))}
                    </svg>
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
