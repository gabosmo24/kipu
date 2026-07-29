import { getForecasts, getUnlinkedMovements, getFinancialAccounts } from "@/lib/finanzas/queries";
import { mxn } from "@/lib/finanzas/dominio";
import type { FinancialAccount, Forecast, Movimiento } from "@/lib/finanzas/types";
import PronosticoForm from "@/components/finanzas/pronostico-form";
import PronosticoItem from "@/components/finanzas/pronostico-item";
import BotonModal from "@/components/ui/boton-modal";
import PageHead from "@/components/ui/page-head";
import { ArrowDownLeft, ArrowUpRight, LineChart } from "lucide-react";

export const dynamic = "force-dynamic";

function Seccion({
  titulo,
  icon: Icon,
  tone,
  items,
  candidates,
  accounts,
  vacio,
}: {
  titulo: string;
  icon: typeof ArrowDownLeft;
  tone: "in" | "out";
  items: Forecast[];
  candidates: Movimiento[];
  accounts: FinancialAccount[];
  vacio: string;
}) {
  const total = items.reduce((s, f) => s + f.forecast_amount, 0);
  const real = items.reduce((s, f) => s + (f.actual_amount ?? 0), 0);
  const toneCls = tone === "in" ? "text-success" : "text-danger";

  return (
    <section>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Icon size={15} className={toneCls} /> {titulo}
        </h2>
        {total > 0 && (
          <span className="font-mono text-xs font-medium text-muted">
            Pronóstico: {tone === "in" ? "+" : "−"}
            {mxn(total)}
            {real > 0 && (
              <>
                {" · "}
                <span className={toneCls}>
                  Real: {tone === "in" ? "+" : "−"}
                  {mxn(real)}
                </span>
              </>
            )}
          </span>
        )}
      </div>
      {items.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
          {vacio}
        </p>
      ) : (
        <ul className="flex flex-col gap-2 stagger">
          {items.map((f) => (
            <PronosticoItem key={f.id} forecast={f} candidates={candidates} accounts={accounts} />
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function PronosticosPage() {
  const [forecasts, inflows, outflows, accounts] = await Promise.all([
    getForecasts(),
    getUnlinkedMovements("inflow"),
    getUnlinkedMovements("outflow"),
    getFinancialAccounts(),
  ]);

  const ingresos = forecasts.filter((f) => f.event_type === "inflow");
  const egresos = forecasts.filter((f) => f.event_type === "outflow");

  return (
    <div className="w-full">
      <PageHead
        icon={LineChart}
        title="Pronósticos"
        sub="Estima ingresos y egresos por venir; el flujo los usa hasta que registras el real."
      >
        <BotonModal label="Nuevo pronóstico" title="Nuevo pronóstico" icon="pronostico">
          <PronosticoForm />
        </BotonModal>
      </PageHead>

      <div className="space-y-8">
        <Seccion
          titulo="Ingresos"
          icon={ArrowDownLeft}
          tone="in"
          items={ingresos}
          candidates={inflows}
          accounts={accounts}
          vacio="Sin ingresos pronosticados."
        />
        <Seccion
          titulo="Egresos"
          icon={ArrowUpRight}
          tone="out"
          items={egresos}
          candidates={outflows}
          accounts={accounts}
          vacio="Sin egresos pronosticados."
        />
      </div>
    </div>
  );
}
