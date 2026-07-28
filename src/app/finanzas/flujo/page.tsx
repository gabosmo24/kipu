import { TrendingUp, TriangleAlert } from "lucide-react";
import { getCashflowMatrix } from "@/lib/finanzas/queries";
import { mxn } from "@/lib/finanzas/dominio";
import FlujoSemana from "@/components/finanzas/flujo-semana";

export const dynamic = "force-dynamic";

function Kpi({
  label,
  value,
  tone = "text",
}: {
  label: string;
  value: string;
  tone?: "text" | "success" | "danger";
}) {
  const cls = tone === "success" ? "text-success" : tone === "danger" ? "text-danger" : "text-text";
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className={`mt-1 font-mono text-lg font-semibold ${cls}`}>{value}</div>
    </div>
  );
}

export default async function FlujoPage() {
  const m = await getCashflowMatrix();
  const runwayWeek = m.runway_week_index != null ? m.weeks[m.runway_week_index] : null;

  return (
    <div className="max-w-2xl">
      <p className="mb-4 flex items-center gap-2 text-sm text-muted">
        <TrendingUp size={16} className="text-accent" />
        Proyección semana a semana hasta fin de año.
      </p>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Kpi label="Saldo hoy" value={mxn(m.saldo_inicial)} tone={m.saldo_inicial >= 0 ? "text" : "danger"} />
        <Kpi
          label="Saldo proyectado (fin)"
          value={mxn(m.totales.saldo_final_last)}
          tone={m.totales.saldo_final_last >= 0 ? "success" : "danger"}
        />
        <Kpi
          label="Neto del periodo"
          value={`${m.totales.neto >= 0 ? "+" : "−"}${mxn(Math.abs(m.totales.neto))}`}
          tone={m.totales.neto >= 0 ? "success" : "danger"}
        />
      </div>

      {runwayWeek ? (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-danger bg-danger/5 p-3 text-sm">
          <TriangleAlert size={16} className="mt-0.5 shrink-0 text-danger" />
          <span>
            El saldo se vuelve <strong>negativo</strong> en la semana del{" "}
            <strong>{runwayWeek.label}</strong> ({mxn(runwayWeek.saldo_final)}). Ajusta gastos o
            adelanta ingresos antes de esa fecha.
          </span>
        </div>
      ) : (
        <div className="mb-4 rounded-xl border border-line bg-surface p-3 text-sm text-muted">
          El saldo se mantiene positivo en todo el horizonte proyectado. 👍
        </div>
      )}

      {m.deuda_msi_inicial > 0 && (
        <p className="mb-4 text-xs text-muted">
          Deuda MSI actual: <span className="font-mono">{mxn(m.deuda_msi_inicial)}</span> (baja con
          cada mensualidad).
        </p>
      )}

      <div className="flex flex-col gap-2">
        {m.weeks.map((w) => (
          <FlujoSemana key={w.index} week={w} runway={w.index === m.runway_week_index} />
        ))}
      </div>
    </div>
  );
}
