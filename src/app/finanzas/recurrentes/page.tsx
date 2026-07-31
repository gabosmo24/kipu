import { getRecurringItems, getFinancialAccounts } from "@/lib/finanzas/queries";
import RecurrenteForm from "@/components/finanzas/recurrente-form";
import RecurrenteItem from "@/components/finanzas/recurrente-item";
import BotonModal from "@/components/ui/boton-modal";
import PageHead from "@/components/ui/page-head";
import { Repeat } from "lucide-react";
import { EstadoVacio } from "@/components/ui/paneles";

export const dynamic = "force-dynamic";

export default async function RecurrentesPage() {
  const [items, accounts] = await Promise.all([getRecurringItems(), getFinancialAccounts()]);

  return (
    <div className="w-full">
      <PageHead icon={Repeat} title="Recurrentes" sub="Gastos e ingresos que se repiten cada mes o quincena.">
        <BotonModal label="Nuevo recurrente" title="Nuevo recurrente" icon="recurrente" wide><RecurrenteForm accounts={accounts} /></BotonModal>
      </PageHead>

      {items.length === 0 ? (
        <EstadoVacio>
          Sin recurrentes. Agrega internet, renta, nómina… con “Nuevo recurrente”.
        </EstadoVacio>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((it) => (
            <RecurrenteItem key={it.id} item={it} accounts={accounts} />
          ))}
        </ul>
      )}
    </div>
  );
}
