"use client";

import { useState } from "react";
import { ChevronRight, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import type { MatrixWeek } from "@/lib/finanzas/types";
import { mxn } from "@/lib/finanzas/dominio";

export default function FlujoSemana({
  week,
  runway,
}: {
  week: MatrixWeek;
  runway: boolean;
}) {
  const [open, setOpen] = useState(false);
  const hasCells = week.cells.length > 0;
  const negativo = week.saldo_final < 0;

  return (
    <div
      className={`rounded-app border bg-surface ${
        runway ? "border-danger" : "border-line"
      }`}
    >
      <button
        type="button"
        onClick={() => hasCells && setOpen((v) => !v)}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
      >
        <ChevronRight
          size={15}
          className={`shrink-0 text-muted transition-transform ${
            hasCells ? "" : "opacity-0"
          } ${open ? "rotate-90" : ""}`}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-sm font-medium">
            {week.label}
            {week.estado === "en_curso" && (
              <span className="rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent">
                en curso
              </span>
            )}
            {runway && (
              <span className="rounded-full bg-danger/10 px-1.5 py-0.5 text-[10px] font-medium text-danger">
                sin fondos
              </span>
            )}
          </div>
          <div className="mt-0.5 flex gap-3 text-xs text-muted">
            {week.entradas > 0 && <span className="text-success">+{mxn(week.entradas)}</span>}
            {week.salidas > 0 && <span className="text-danger">−{mxn(week.salidas)}</span>}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div
            className={`font-mono text-sm font-semibold ${
              negativo ? "text-danger" : "text-text"
            }`}
          >
            {mxn(week.saldo_final)}
          </div>
          <div
            className={`font-mono text-[11px] ${
              week.neto >= 0 ? "text-success" : "text-danger"
            }`}
          >
            {week.neto >= 0 ? "+" : "−"}
            {mxn(Math.abs(week.neto))}
          </div>
        </div>
      </button>

      {open && hasCells && (
        <div className="border-t border-line px-3 py-2">
          <ul className="flex flex-col gap-1">
            {week.cells
              .slice()
              .sort((a, b) => b.amount - a.amount)
              .map((c, i) => (
                <li key={`${c.category}-${c.tone}-${i}`} className="flex items-center gap-2 text-sm">
                  {c.tone === "in" ? (
                    <ArrowDownLeft size={13} className="text-success" />
                  ) : (
                    <ArrowUpRight size={13} className="text-danger" />
                  )}
                  <span className="flex-1 text-muted">{c.categoryLabel}</span>
                  <span className={`font-mono ${c.tone === "in" ? "text-success" : "text-text"}`}>
                    {c.tone === "in" ? "+" : "−"}
                    {mxn(c.amount)}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      )}
    </div>
  );
}
