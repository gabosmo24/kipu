import { getIncomeStreams } from "@/lib/finanzas/queries";
import { mxn } from "@/lib/finanzas/dominio";
import IngresoForm from "@/components/finanzas/ingreso-form";
import IngresoItem from "@/components/finanzas/ingreso-item";
import BotonModal from "@/components/ui/boton-modal";

export const dynamic = "force-dynamic";

export default async function IngresosPage() {
  const incomes = await getIncomeStreams();
  const totalMensual = incomes.reduce((s, i) => s + (i.amount_monthly ?? 0), 0);

  return (
    <div className="w-full">
      <div className="mb-4 flex items-center justify-between gap-3">
        {incomes.length > 0 ? (
          <div>
            <div className="text-xs text-muted">Ingreso mensual total</div>
            <div className="font-mono text-lg font-semibold text-success">{mxn(totalMensual)}</div>
          </div>
        ) : (
          <span />
        )}
        <BotonModal label="Nuevo ingreso" title="Nuevo ingreso">
          {(close) => <IngresoForm onDone={close} />}
        </BotonModal>
      </div>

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
