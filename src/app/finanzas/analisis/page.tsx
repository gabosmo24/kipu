import PageHead from "@/components/ui/page-head";
import { BarChart3 } from "lucide-react";
import Link from "next/link";
import { getAnalytics } from "@/lib/finanzas/queries";
import { mxn } from "@/lib/finanzas/dominio";

export const dynamic = "force-dynamic";

function monthLabel(ym: string): string {
  const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  return `${meses[Number(ym.slice(5, 7)) - 1]} ${ym.slice(2, 4)}`;
}

export default async function AnalisisPage({
  searchParams,
}: {
  searchParams: Promise<{ months?: string }>;
}) {
  const sp = await searchParams;
  const months = [3, 6, 12].includes(Number(sp.months)) ? Number(sp.months) : 6;
  const a = await getAnalytics({ months });

  const tasaAhorro = a.total_in > 0 ? (a.total_in - a.total_out) / a.total_in : 0;
  const mejorMes = a.months.reduce<null | (typeof a.months)[number]>(
    (best, m) => (best == null || m.neto > best.neto ? m : best),
    null
  );
  const maxMonth = Math.max(1, ...a.months.map((m) => Math.max(m.inflow, m.outflow)));
  const egresos = a.categories.filter((c) => c.outflow > 0).slice(0, 8);
  const maxCat = Math.max(1, ...egresos.map((c) => c.outflow));

  return (
    <div className="w-full">
      <PageHead icon={BarChart3} title="Análisis" sub="Histórico de ingresos y egresos." />
      <div className="mb-5 flex items-center justify-between">
        <div className="flex gap-1 rounded-app bg-surface-2 p-1">
          {[3, 6, 12].map((m) => (
            <Link
              key={m}
              href={`/finanzas/analisis?months=${m}`}
              className={`rounded-chip px-3 py-1 text-sm font-medium transition-colors ${
                months === m ? "bg-surface text-text shadow-reposo" : "text-muted"
              }`}
            >
              {m}m
            </Link>
          ))}
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-panel border border-line bg-surface p-4">
          <div className="text-xs text-muted">Ingresos</div>
          <div className="mt-1 font-mono text-base font-semibold text-success">{mxn(a.total_in)}</div>
        </div>
        <div className="rounded-panel border border-line bg-surface p-4">
          <div className="text-xs text-muted">Egresos</div>
          <div className="mt-1 font-mono text-base font-semibold text-danger">{mxn(a.total_out)}</div>
        </div>
        <div className="rounded-panel border border-line bg-surface p-4">
          <div className="text-xs text-muted">Tasa de ahorro</div>
          <div className={`mt-1 font-mono text-base font-semibold ${tasaAhorro >= 0 ? "text-success" : "text-danger"}`}>
            {Math.round(tasaAhorro * 100)}%
          </div>
        </div>
        <div className="rounded-panel border border-line bg-surface p-4">
          <div className="text-xs text-muted">Mejor mes</div>
          <div className="mt-1 text-base font-semibold">{mejorMes ? monthLabel(mejorMes.month) : "—"}</div>
        </div>
      </div>

      {a.months.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Sin movimientos en el periodo.
        </p>
      ) : (
        <>
          <h2 className="mb-3 text-sm font-semibold text-muted">Ingresos vs egresos por mes</h2>
          <div className="mb-8 space-y-3">
            {a.months.map((m) => (
              <div key={m.month}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-medium">{monthLabel(m.month)}</span>
                  <span className={`font-mono ${m.neto >= 0 ? "text-success" : "text-danger"}`}>
                    {m.neto >= 0 ? "+" : "−"}
                    {mxn(Math.abs(m.neto))}
                  </span>
                </div>
                <div className="flex h-2 gap-1">
                  <div className="flex-1 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-success" style={{ width: `${(m.inflow / maxMonth) * 100}%` }} />
                  </div>
                  <div className="flex-1 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-danger" style={{ width: `${(m.outflow / maxMonth) * 100}%` }} />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <h2 className="mb-3 text-sm font-semibold text-muted">Egresos por categoría</h2>
          <div className="space-y-2">
            {egresos.map((c) => (
              <div key={c.category}>
                <div className="mb-1 flex justify-between text-xs">
                  <span>{c.label}</span>
                  <span className="font-mono text-muted">{mxn(c.outflow)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${(c.outflow / maxCat) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
