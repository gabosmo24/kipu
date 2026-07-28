import { getRecurringItems } from "@/lib/finanzas/queries";
import RecurrenteForm from "@/components/finanzas/recurrente-form";
import RecurrenteItem from "@/components/finanzas/recurrente-item";

export const dynamic = "force-dynamic";

export default async function RecurrentesPage() {
  const items = await getRecurringItems();

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_20rem] md:items-start">
      <div className="md:order-1">
        {items.length === 0 ? (
          <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
            Sin recurrentes. Agrega gastos/ingresos que se repiten (internet, renta, nómina…).
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((it) => (
              <RecurrenteItem key={it.id} item={it} />
            ))}
          </ul>
        )}
      </div>
      <div className="md:order-2 md:sticky md:top-6">
        <RecurrenteForm />
      </div>
    </div>
  );
}
