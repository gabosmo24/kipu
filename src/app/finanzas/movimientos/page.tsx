import {
  getFinancialAccounts,
  getMovements,
  getSubcategories,
} from "@/lib/finanzas/queries";
import MovimientoForm from "@/components/finanzas/movimiento-form";
import MovimientoItem from "@/components/finanzas/movimiento-item";
import TraspasoForm from "@/components/finanzas/traspaso-form";
import BotonModal from "@/components/ui/boton-modal";
import PageHead from "@/components/ui/page-head";
import { ArrowUpRight } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function MovimientosPage() {
  const [accounts, movimientos, subcats] = await Promise.all([
    getFinancialAccounts(),
    getMovements(),
    getSubcategories(),
  ]);

  return (
    <div className="w-full">
      <PageHead icon={ArrowUpRight} title="Egresos" sub="Ingresos y egresos registrados.">
        <BotonModal label="Nuevo movimiento" title="Nuevo movimiento" wide>
          <MovimientoForm accounts={accounts} subcats={subcats}/>
        </BotonModal>
        <BotonModal label="Traspaso" title="Traspaso entre cuentas" variant="outline">
          <TraspasoForm accounts={accounts}/>
        </BotonModal>
      </PageHead>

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
