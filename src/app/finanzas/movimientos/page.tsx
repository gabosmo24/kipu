import {
  getFinancialAccounts,
  getMovements,
  getSubcategories,
} from "@/lib/finanzas/queries";
import MovimientoForm from "@/components/finanzas/movimiento-form";
import MovimientoItem from "@/components/finanzas/movimiento-item";
import TraspasoForm from "@/components/finanzas/traspaso-form";
import BotonModal from "@/components/ui/boton-modal";

export const dynamic = "force-dynamic";

export default async function MovimientosPage() {
  const [accounts, movimientos, subcats] = await Promise.all([
    getFinancialAccounts(),
    getMovements(),
    getSubcategories(),
  ]);

  return (
    <div className="w-full">
      <div className="mb-4 flex flex-wrap gap-2">
        <BotonModal label="Nuevo movimiento" title="Nuevo movimiento" wide>
          {(close) => <MovimientoForm accounts={accounts} subcats={subcats} onDone={close} />}
        </BotonModal>
        <BotonModal label="Traspaso" title="Traspaso entre cuentas" variant="outline">
          {(close) => <TraspasoForm accounts={accounts} onDone={close} />}
        </BotonModal>
      </div>

      {movimientos.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Sin movimientos todavía. Registra el primero con “Nuevo movimiento”.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {movimientos.map((m) => (
            <MovimientoItem key={m.id} mov={m} accounts={accounts} />
          ))}
        </ul>
      )}
    </div>
  );
}
