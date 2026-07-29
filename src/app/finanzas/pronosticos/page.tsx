import { getForecasts, getUnlinkedMovements } from "@/lib/finanzas/queries";
import PronosticoForm from "@/components/finanzas/pronostico-form";
import PronosticoItem from "@/components/finanzas/pronostico-item";
import BotonModal from "@/components/ui/boton-modal";

export const dynamic = "force-dynamic";

export default async function PronosticosPage() {
  const [forecasts, inflows, outflows] = await Promise.all([
    getForecasts(),
    getUnlinkedMovements("inflow"),
    getUnlinkedMovements("outflow"),
  ]);

  return (
    <div className="w-full">
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">
          Estima tus ingresos y egresos por venir; el flujo usa el estimado hasta que registras el
          real, y aquí comparas la diferencia. Es tu <strong>pronóstico de finanzas</strong>.
        </p>
        <BotonModal label="Nuevo pronóstico" title="Nuevo pronóstico">
          {(close) => <PronosticoForm onDone={close} />}
        </BotonModal>
      </div>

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
            />
          ))}
        </ul>
      )}
    </div>
  );
}
