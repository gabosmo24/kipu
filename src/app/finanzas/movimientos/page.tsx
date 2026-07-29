import {
  getFinancialAccounts,
  getMovements,
  getSubcategories,
} from "@/lib/finanzas/queries";
import MovimientoForm from "@/components/finanzas/movimiento-form";
import MovimientoItem from "@/components/finanzas/movimiento-item";
import TraspasoForm from "@/components/finanzas/traspaso-form";

export const dynamic = "force-dynamic";

export default async function MovimientosPage() {
  const [accounts, movimientos, subcats] = await Promise.all([
    getFinancialAccounts(),
    getMovements(),
    getSubcategories(),
  ]);

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_20rem] md:items-start">
      {/* Lista */}
      <div className="md:order-1">
        {movimientos.length === 0 ? (
          <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
            Sin movimientos todavía. Registra el primero →
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {movimientos.map((m) => (
              <MovimientoItem key={m.id} mov={m} accounts={accounts} />
            ))}
          </ul>
        )}
      </div>

      {/* Alta (sticky en desktop) */}
      <div className="md:order-2 md:sticky md:top-6 space-y-3">
        <MovimientoForm accounts={accounts} subcats={subcats} />
        <TraspasoForm accounts={accounts} />
      </div>
    </div>
  );
}
