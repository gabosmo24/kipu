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
  runway: boolean;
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
  const runwayStart = m.runway_week_index != null ? m.weeks[m.runway_week_index]?.start : null;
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
      runway: runwayStart != null && g.weeks.some((w) => w.start === runwayStart),
    };
  });
}

// Escala de la barrita del saldo: el cero queda a la misma altura en todas las
// columnas, así que lo que está bajo la línea es saldo negativo de verdad.
function escalaSaldo(cols: Col[]) {
  const arriba = Math.max(0, ...cols.map((c) => c.saldo_final));
  const abajo = Math.max(0, ...cols.map((c) => -c.saldo_final));
  const total = arriba + abajo;
  return {
    cero: total === 0 ? 100 : (arriba / total) * 100,
    alto: (v: number) => (total === 0 ? 0 : (Math.abs(v) / total) * 100),
  };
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
                  className={`${cellW} font-semibold ${
                    c.runway ? "bg-danger/10" : c.now ? "bg-accent-soft/40" : ""
                  } ${c.saldo_final < 0 ? "text-danger" : "text-text"}`}
                >
                  {compact(c.saldo_final)}
                </td>
              ))}
            </tr>
            {/* El saldo, en barras: de un vistazo se ve dónde cruza el cero. */}
            <tr className="border-t border-line/50">
              <td className={`${stickyCol} px-3 pb-2 pt-1 text-[11px] text-muted`}>Tendencia</td>
              {cols.map((c) => {
                const alto = escala.alto(c.saldo_final);
                const negativo = c.saldo_final < 0;
                return (
                  <td
                    key={c.key}
                    title={c.saldo_final.toLocaleString("es-MX")}
                    className={`px-2 pb-2 pt-1 ${
                      c.runway ? "bg-danger/10" : c.now ? "bg-accent-soft/40" : ""
                    }`}
                  >
                    <div className="relative h-10 w-full">
                      {/* La línea del cero se repite por celda y se ve continua. */}
                      <div
                        className="absolute inset-x-0 border-t border-dashed border-line"
                        style={{ top: `${escala.cero}%` }}
                        aria-hidden
                      />
                      <div
                        className={`absolute inset-x-2 rounded-[2px] ${
                          negativo ? "bg-danger/70" : "bg-success/70"
                        }`}
                        style={{
                          height: `max(2px, ${alto}%)`,
                          ...(negativo
                            ? { top: `${escala.cero}%` }
                            : { bottom: `${100 - escala.cero}%` }),
                        }}
                      />
                    </div>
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
