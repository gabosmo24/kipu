import { getIncomeStreams } from "@/lib/finanzas/queries";
import { mxn } from "@/lib/finanzas/dominio";
import IngresoForm from "@/components/finanzas/ingreso-form";
import IngresoItem from "@/components/finanzas/ingreso-item";

export const dynamic = "force-dynamic";

export default async function IngresosPage() {
  const incomes = await getIncomeStreams();
  const totalMensual = incomes.reduce((s, i) => s + (i.amount_monthly ?? 0), 0);

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_20rem] md:items-start">
      <div className="md:order-1">
        {incomes.length > 0 && (
          <div className="mb-4 rounded-xl border border-line bg-surface p-4">
            <div className="text-xs text-muted">Ingreso mensual total</div>
            <div className="mt-1 font-mono text-lg font-semibold text-success">
              {mxn(totalMensual)}
            </div>
          </div>
        )}
        {incomes.length === 0 ? (
          <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
            Sin fuentes de ingreso. Agrega la primera →
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {incomes.map((i) => (
              <IngresoItem key={i.id} income={i} />
            ))}
          </ul>
        )}
      </div>
      <div className="md:order-2 md:sticky md:top-6">
        <IngresoForm />
      </div>
    </div>
  );
}
