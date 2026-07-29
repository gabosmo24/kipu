import { getForecasts, getUnlinkedMovements } from "@/lib/finanzas/queries";
import PronosticoForm from "@/components/finanzas/pronostico-form";
import PronosticoItem from "@/components/finanzas/pronostico-item";

export const dynamic = "force-dynamic";

export default async function PronosticosPage() {
  const [forecasts, inflows, outflows] = await Promise.all([
    getForecasts(),
    getUnlinkedMovements("inflow"),
    getUnlinkedMovements("outflow"),
  ]);

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_20rem] md:items-start">
      <div className="md:order-1">
        <p className="mb-4 text-sm text-muted">
          Estima un movimiento futuro; el flujo lo usa hasta que registres el real.
        </p>
        {forecasts.length === 0 ? (
          <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
            Sin pronósticos. Crea el primero →
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {forecasts.map((f) => (
              <PronosticoItem
                key={f.id}
                forecast={f}
                candidates={f.event_type === "inflow" ? inflows : outflows}
              />
            ))}
          </ul>
        )}
      </div>
      <div className="md:order-2 md:sticky md:top-6">
        <PronosticoForm />
      </div>
    </div>
  );
}
