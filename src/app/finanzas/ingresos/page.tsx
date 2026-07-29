import { getIncomeStreams } from "@/lib/finanzas/queries";
import { mxn } from "@/lib/finanzas/dominio";
import IngresoForm from "@/components/finanzas/ingreso-form";
import IngresoItem from "@/components/finanzas/ingreso-item";
import BotonModal from "@/components/ui/boton-modal";
import PageHead from "@/components/ui/page-head";
import { ArrowDownLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function IngresosPage() {
  const incomes = await getIncomeStreams();
  const totalMensual = incomes.reduce((s, i) => s + (i.amount_monthly ?? 0), 0);

  return (
    <div className="w-full">
      <PageHead icon={ArrowDownLeft} title="Ingresos" sub={incomes.length > 0 ? `Ingreso mensual total: ${mxn(totalMensual)}` : "Tus fuentes de ingreso."}>
        <BotonModal label="Nuevo ingreso" title="Nuevo ingreso"><IngresoForm/></BotonModal>
      </PageHead>

      {incomes.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Sin fuentes de ingreso. Agrega la primera con “Nuevo ingreso”.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {incomes.map((i) => (
            <IngresoItem key={i.id} income={i} />
          ))}
        </ul>
      )}
    </div>
  );
}
