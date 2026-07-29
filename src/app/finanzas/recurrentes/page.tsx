import { getRecurringItems } from "@/lib/finanzas/queries";
import RecurrenteForm from "@/components/finanzas/recurrente-form";
import RecurrenteItem from "@/components/finanzas/recurrente-item";
import BotonModal from "@/components/ui/boton-modal";

export const dynamic = "force-dynamic";

export default async function RecurrentesPage() {
  const items = await getRecurringItems();

  return (
    <div className="w-full">
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-muted">Gastos e ingresos que se repiten cada mes o quincena.</p>
        <BotonModal label="Nuevo recurrente" title="Nuevo recurrente" wide>
          {(close) => <RecurrenteForm onDone={close} />}
        </BotonModal>
      </div>

      {items.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Sin recurrentes. Agrega internet, renta, nómina… con “Nuevo recurrente”.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((it) => (
            <RecurrenteItem key={it.id} item={it} />
          ))}
        </ul>
      )}
    </div>
  );
}
