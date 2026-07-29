import PageHead from "@/components/ui/page-head";
import { RefreshCw } from "lucide-react";
import { getFinancialAccounts } from "@/lib/finanzas/queries";
import SaldosForm from "@/components/finanzas/saldos-form";

export const dynamic = "force-dynamic";

export default async function SaldosPage() {
  const accounts = await getFinancialAccounts();

  if (accounts.length === 0) {
    return (
      <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
        Agrega cuentas primero para capturar sus saldos.
      </p>
    );
  }

  return (
    <div className="w-full">
      <PageHead icon={RefreshCw} title="Actualizar saldos" sub="Captura el saldo real de cada cuenta." />
      <p className="mb-5 text-sm text-muted">
        Captura el saldo real de cada cuenta. En débito/inversión esto fija el
        ancla desde la que se deriva el saldo con tus movimientos.
      </p>
      <SaldosForm accounts={accounts} />
    </div>
  );
}
