import {
  getArchivedIncomeStreams,
  getFinancialAccounts,
  getIncomeStreams,
  getMovements,
  getReceivables,
  getSubcategories,
} from "@/lib/finanzas/queries";
import { mxn } from "@/lib/finanzas/dominio";
import IngresoForm from "@/components/finanzas/ingreso-form";
import IngresoItem from "@/components/finanzas/ingreso-item";
import IngresosArchivados from "@/components/finanzas/ingresos-archivados";
import MovimientoForm from "@/components/finanzas/movimiento-form";
import MovimientoItem from "@/components/finanzas/movimiento-item";
import BotonModal from "@/components/ui/boton-modal";
import PageHead from "@/components/ui/page-head";
import { ArrowDownLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function IngresosPage() {
  const [incomes, recibidos, accounts, receivables, subcats, archivadas] = await Promise.all([
    getIncomeStreams(),
    // Ingresos ya registrados: incluye los cobros hechos desde "Por cobrar".
    getMovements({ type: "inflow", fromDays: 120, toDays: 0 }),
    getFinancialAccounts(),
    getReceivables(),
    getSubcategories(),
    getArchivedIncomeStreams(),
  ]);
  const totalMensual = incomes.reduce((s, i) => s + (i.amount_monthly ?? 0), 0);
  const totalRecibido = recibidos.reduce((s, m) => s + (m.amount ?? 0), 0);

  return (
    <div className="w-full">
      <PageHead
        icon={ArrowDownLeft}
        title="Ingresos"
        sub={
          incomes.length > 0
            ? `Ingreso mensual estimado: ${mxn(totalMensual)}`
            : "Lo que entra: cobros y fuentes."
        }
      >
        <BotonModal label="Registrar ingreso" title="Registrar ingreso" wide>
          <MovimientoForm
            accounts={accounts}
            subcats={subcats}
            receivables={receivables}
            tipoFijo="inflow"
          />
        </BotonModal>
        <BotonModal label="Nueva fuente" title="Nueva fuente de ingreso" variant="outline">
          <IngresoForm />
        </BotonModal>
      </PageHead>

      <section className="mb-8">
        <h2 className="mb-2 flex items-baseline gap-2 text-sm font-semibold">
          Ingresos recibidos
          {totalRecibido > 0 && (
            <span className="font-mono text-xs font-medium text-success">
              +{mxn(totalRecibido)}
            </span>
          )}
        </h2>
        {recibidos.length === 0 ? (
          <p className="rounded-app border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
            Aún no hay ingresos registrados. Usa “Registrar ingreso”; si es el pago de algo
            que te deben, márcalo como cobro y se descuenta de Por cobrar.
          </p>
        ) : (
          <ul className="flex flex-col gap-2 stagger">
            {recibidos.map((m) => (
              <MovimientoItem key={m.id} mov={m} accounts={accounts} />
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold">Fuentes de ingreso</h2>
        {incomes.length === 0 ? (
          <p className="rounded-app border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
            Sin fuentes de ingreso. Agrega la primera con “Nueva fuente”.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {incomes.map((i) => (
              <IngresoItem key={i.id} income={i} />
            ))}
          </ul>
        )}
        {archivadas.length > 0 && (
          <div className="mt-4">
            <IngresosArchivados ingresos={archivadas} />
          </div>
        )}
      </section>
    </div>
  );
}
