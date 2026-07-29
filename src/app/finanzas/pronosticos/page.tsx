import { getForecasts, getUnlinkedMovements, getFinancialAccounts } from "@/lib/finanzas/queries";
import PronosticoForm from "@/components/finanzas/pronostico-form";
import PronosticoItem from "@/components/finanzas/pronostico-item";
import BotonModal from "@/components/ui/boton-modal";
import PageHead from "@/components/ui/page-head";
import { LineChart } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function PronosticosPage() {
  const [forecasts, inflows, outflows, accounts] = await Promise.all([
    getForecasts(),
    getUnlinkedMovements("inflow"),
    getUnlinkedMovements("outflow"),
    getFinancialAccounts(),
  ]);

  return (
    <div className="w-full">
      <PageHead icon={LineChart} title="Pronósticos" sub="Estima ingresos y egresos por venir; el flujo los usa hasta que registras el real.">
        <BotonModal label="Nuevo pronóstico" title="Nuevo pronóstico"><PronosticoForm/></BotonModal>
      </PageHead>

      {forecasts.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Sin pronósticos. Crea el primero con “Nuevo pronóstico”.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {forecasts.map((f) => (
            <PronosticoItem
              key={f.id}
              forecast={f}
              candidates={f.event_type === "inflow" ? inflows : outflows}
              accounts={accounts}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
