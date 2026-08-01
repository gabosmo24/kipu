import PageHead from "@/components/ui/page-head";
import { PiggyBank } from "lucide-react";
import Link from "next/link";
import { TriangleAlert, Info } from "lucide-react";
import {
  getBudgetComparison,
  getEffectiveBudgets,
  getGoalsProgress,
  getFinancialAccounts,
  getSubcategories,
} from "@/lib/finanzas/queries";
import { mxn, todayMx } from "@/lib/finanzas/dominio";
import type { BudgetStatus, SpendClass } from "@/lib/finanzas/types";
import PresupuestoForm, {
  type BudgetPrefill,
} from "@/components/finanzas/presupuesto-form";
import ObjetivoForm from "@/components/finanzas/objetivo-form";
import ObjetivoItem from "@/components/finanzas/objetivo-item";
import SubcategoriaManager from "@/components/finanzas/subcategoria-manager";
import BotonModal from "@/components/ui/boton-modal";
import CategoriasOcultas from "@/components/finanzas/categorias-ocultas";
import { getCategoriasOcultas } from "@/lib/finanzas/categorias";
import { EstadoVacio } from "@/components/ui/paneles";

export const dynamic = "force-dynamic";

const STATUS: Record<BudgetStatus, { label: string; cls: string; bar: string }> = {
  saludable: { label: "Saludable", cls: "text-success", bar: "bg-success" },
  observacion: { label: "Observación", cls: "text-warning", bar: "bg-warning" },
  riesgo: { label: "Riesgo", cls: "text-warning", bar: "bg-warning" },
  excedido: { label: "Excedido", cls: "text-danger", bar: "bg-danger" },
};

function Stat({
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
    <div className="rounded-panel border border-line bg-surface p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className={`mt-1 font-mono text-base font-semibold ${cls}`}>{value}</div>
    </div>
  );
}

export default async function PresupuestoPage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string; mes?: string }>;
}) {
  const sp = await searchParams;
  const month = sp.mes ?? todayMx().slice(0, 7);
  const vista = sp.vista === "configurar" || sp.vista === "objetivos" ? sp.vista : "comparativo";

  const tabs = [
    { key: "comparativo", label: "Comparativo", href: "/finanzas/presupuesto" },
    { key: "configurar", label: "Configurar", href: "/finanzas/presupuesto?vista=configurar" },
    { key: "objetivos", label: "Objetivos", href: "/finanzas/presupuesto?vista=objetivos" },
  ];

  return (
    <div>
      <PageHead icon={PiggyBank} title="Presupuesto" sub="Presupuesto vs pronóstico vs real, y tus objetivos." />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex gap-1 rounded-app bg-surface-2 p-1">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={t.href}
              className={`rounded-chip px-3 py-1 text-sm font-medium transition-colors ${
                vista === t.key ? "bg-surface text-text shadow-reposo" : "text-muted"
              }`}
            >
              {t.label}
            </Link>
          ))}
        </div>
        <span className="text-sm text-muted">{month}</span>
      </div>

      {vista === "configurar" ? (
        <ConfigurarView month={month} />
      ) : vista === "objetivos" ? (
        <ObjetivosView month={month} />
      ) : (
        <ComparativoView month={month} />
      )}
    </div>
  );
}

async function ObjetivosView({ month }: { month: string }) {
  const [progress, accounts] = await Promise.all([
    getGoalsProgress(month),
    getFinancialAccounts(),
  ]);
  return (
    <div>
      <div className="mb-3 flex justify-end">
        <BotonModal label="Crear objetivo" title="Nuevo objetivo" icon="objetivo" wide>
          <ObjetivoForm accounts={accounts} />
        </BotonModal>
      </div>
      {progress.goals.length === 0 ? (
        <EstadoVacio>
          Sin objetivos aún. Crea el primero con “Crear objetivo”.
        </EstadoVacio>
      ) : (
        <div className="space-y-3 stagger">
          {progress.goals.map((g) => (
            <ObjetivoItem key={g.id} goal={g} accounts={accounts} />
          ))}
        </div>
      )}
    </div>
  );
}

async function ConfigurarView({ month }: { month: string }) {
  const [{ budgets }, subcats, ocultas] = await Promise.all([
    getEffectiveBudgets(month),
    getSubcategories(),
    getCategoriasOcultas(),
  ]);
  const prefill: BudgetPrefill = {};
  for (const b of budgets) {
    if (b.subcategory !== "") continue;
    prefill[b.category] = { monthly: b.monthly, cls: b.spend_class as SpendClass };
  }
  return (
    <>
      <p className="mb-4 text-sm text-muted">
        Define cuánto planeas gastar por categoría al mes. El presupuesto discrecional
        se prorratea al flujo semanal.
      </p>
      <PresupuestoForm month={month} prefill={prefill} />
      <CategoriasOcultas ocultas={ocultas} />
      <SubcategoriaManager subcats={subcats} />
    </>
  );
}

async function ComparativoView({ month }: { month: string }) {
  const cmp = await getBudgetComparison(month);
  const inc = cmp.income;

  return (
    <div>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Ingreso proyectado" value={mxn(inc.ing_proyectado)} tone="success" />
        <Stat label="Comprometido" value={mxn(inc.comprometido)} tone="text" />
        <Stat label="Cap. de ahorro" value={mxn(inc.cap_ahorro)} tone={inc.cap_ahorro >= 0 ? "success" : "danger"} />
        <Stat
          label="Saldo al cierre"
          value={inc.saldo_cierre != null ? mxn(inc.saldo_cierre) : "—"}
          tone={inc.saldo_cierre != null && inc.saldo_cierre < 0 ? "danger" : "text"}
        />
      </div>

      {cmp.alerts.length > 0 && (
        <div className="mb-4 space-y-1.5">
          {cmp.alerts.map((a, i) => (
            <div
              key={i}
              className={`flex items-start gap-2 rounded-app border p-2.5 text-sm ${
                a.severity === "danger"
                  ? "border-danger/40 bg-danger/5"
                  : "border-warning/40 bg-warning/5"
              }`}
            >
              {a.severity === "danger" ? (
                <TriangleAlert size={15} className="mt-0.5 shrink-0 text-danger" />
              ) : (
                <Info size={15} className="mt-0.5 shrink-0 text-warning" />
              )}
              <span>{a.message}</span>
            </div>
          ))}
        </div>
      )}

      {cmp.rows.length === 0 ? (
        <EstadoVacio>
          Sin datos de gasto ni presupuesto este mes. Ve a{" "}
          <Link href="/finanzas/presupuesto?vista=configurar" className="text-accent">
            Configurar
          </Link>
          .
        </EstadoVacio>
      ) : (
        /* Tres columnas de 80 px fijas comprimían la de categoría en pantalla
           angosta, en vez de dejar desplazar. Se resuelve como en Flujo, que es
           la única tabla de la app que ya lo tenía bien. */
        <div className="scroll-estable -mx-1 overflow-x-auto px-1">
          <div className="min-w-[34rem] space-y-2">
          <div className="flex px-3 text-micro font-medium uppercase tracking-wide text-muted">
            <span className="flex-1">Categoría</span>
            <span className="w-20 text-right">Presup.</span>
            <span className="w-20 text-right">Pronóst.</span>
            <span className="w-20 text-right">Real</span>
          </div>
          {cmp.rows.map((r) => {
            const st = STATUS[r.estatus];
            const pct = r.presupuesto > 0 ? Math.min(1.2, r.real / r.presupuesto) : 0;
            return (
              <div key={r.category} className="rounded-app border border-line bg-surface px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex-1 truncate text-sm font-medium">{r.categoryLabel}</span>
                  <span className="w-20 text-right font-mono text-sm text-muted">
                    {r.presupuesto > 0 ? mxn(r.presupuesto) : "—"}
                  </span>
                  <span className="w-20 text-right font-mono text-sm">{mxn(r.pronostico)}</span>
                  <span className="w-20 text-right font-mono text-sm font-semibold">
                    {mxn(r.real)}
                  </span>
                </div>
                {r.presupuesto > 0 && (
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                      <div className={`h-full rounded-full ${st.bar}`} style={{ width: `${Math.min(100, pct * 100)}%` }} />
                    </div>
                    <span className={`text-micro font-medium ${st.cls}`}>{st.label}</span>
                  </div>
                )}
                {r.subrows.length > 0 && (
                  <ul className="mt-2 space-y-1 border-t border-line pt-2">
                    {r.subrows.map((s) => (
                      <li key={s.id} className="flex items-center pl-3 text-xs text-muted">
                        <span className="flex-1 truncate">{s.label}</span>
                        <span className="w-20 text-right font-mono">{s.presupuesto > 0 ? mxn(s.presupuesto) : "—"}</span>
                        <span className="w-20 text-right font-mono" />
                        <span className="w-20 text-right font-mono text-text">{mxn(s.real)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}

          <div className="flex px-3 pt-2 text-sm font-semibold">
            <span className="flex-1">Total</span>
            <span className="w-20 text-right font-mono text-muted">{mxn(cmp.totals.presupuesto)}</span>
            <span className="w-20 text-right font-mono">{mxn(cmp.totals.pronostico)}</span>
            <span className="w-20 text-right font-mono">{mxn(cmp.totals.real)}</span>
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
