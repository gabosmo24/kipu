import {
  getFinancialAccounts,
  accountsOverview,
  getFinancialKpis,
} from "@/lib/finanzas/queries";
import { mxn, KIND_LABEL } from "@/lib/finanzas/dominio";
import type { FinancialAccount } from "@/lib/finanzas/types";
import CuentaCard from "@/components/finanzas/cuenta-card";
import NuevaCuentaForm from "@/components/finanzas/nueva-cuenta-form";

export const dynamic = "force-dynamic";

// Orden de despliegue de los grupos de cuentas.
const KIND_ORDER: FinancialAccount["kind"][] = [
  "debit",
  "investment",
  "credit_card",
  "loan",
];

function Kpi({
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
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className={`mt-1 font-mono text-lg font-semibold ${toneCls}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-muted">{sub}</div>}
    </div>
  );
}

export default async function FinanzasPage() {
  const [accounts, kpis] = await Promise.all([
    getFinancialAccounts(),
    getFinancialKpis(),
  ]);
  const ov = accountsOverview(accounts);
  const porCobrar = kpis.por_cobrar_liquido + kpis.por_cobrar_espejo;

  const grouped = KIND_ORDER.map((kind) => ({
    kind,
    items: accounts.filter((a) => a.kind === kind),
  })).filter((g) => g.items.length > 0);

  return (
    <div>
      <header className="mb-6 flex items-center justify-between gap-4">
        <p className="text-sm text-muted">
          {ov.cuentas_count === 0
            ? "Aún no tienes cuentas."
            : `${ov.cuentas_count} cuenta${ov.cuentas_count === 1 ? "" : "s"}.`}
        </p>
        <NuevaCuentaForm />
      </header>

      {ov.cuentas_count > 0 && (
        <section className="mb-8 grid grid-cols-2 gap-3 stagger sm:grid-cols-4">
          <Kpi
            label="Patrimonio económico"
            value={mxn(kpis.neto_economico)}
            tone={kpis.neto_economico >= 0 ? "success" : "danger"}
            sub={`Jurídico ${mxn(kpis.neto)}`}
          />
          <Kpi
            label="Activos"
            value={mxn(kpis.activos)}
            tone="success"
            sub={porCobrar > 0 ? `+ ${mxn(porCobrar)} por cobrar` : undefined}
          />
          <Kpi label="Pasivos" value={mxn(kpis.pasivos)} tone="danger" sub={kpis.deuda_espejo > 0 ? `${mxn(kpis.deuda_espejo)} espejo` : undefined} />
          <Kpi
            label="Uso de crédito"
            value={`${Math.round(kpis.ldc_pct_uso)}%`}
            sub={`${mxn(kpis.ldc_usada)} de ${mxn(kpis.ldc_total)}`}
          />
        </section>
      )}

      {accounts.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Agrega tu primera cuenta para empezar a llevar el control.
        </p>
      ) : (
        <div className="space-y-6">
          {grouped.map((g) => (
            <section key={g.kind}>
              <h2 className="mb-2 text-sm font-semibold text-muted">
                {KIND_LABEL[g.kind]}
              </h2>
              <div className="grid grid-cols-1 gap-3 stagger sm:grid-cols-2">
                {g.items.map((a) => (
                  <CuentaCard key={a.id} account={a} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
