import PageHead from "@/components/ui/page-head";
import { RefreshCw } from "lucide-react";
import { getFinancialAccounts } from "@/lib/finanzas/queries";
import SaldosForm from "@/components/finanzas/saldos-form";
import { EstadoVacio } from "@/components/ui/paneles";

export const dynamic = "force-dynamic";

export default async function SaldosPage() {
  const accounts = await getFinancialAccounts();

  if (accounts.length === 0) {
    return (
      <EstadoVacio>
        Agrega cuentas primero para capturar sus saldos.
      </EstadoVacio>
    );
  }

  return (
    <div className="w-full">
      <PageHead icon={RefreshCw} title="Actualizar saldos" sub="Captura el saldo real de cada cuenta." />
      <p className="mb-5 text-sm text-muted">
        En débito, efectivo e inversión esto fija el ancla desde la que se deriva el saldo
        con tus movimientos.
      </p>
      <SaldosForm accounts={accounts} />
    </div>
  );
}
