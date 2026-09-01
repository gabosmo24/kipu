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
      {/* Cómo funciona el ancla, dicho aquí y no solo en el código: la regla
          —solo cuenta lo POSTERIOR a la fecha capturada— es la que hace que un
          movimiento con fecha de antes no mueva el saldo, y sin explicarla eso
          se lee como que la captura no sirvió. */}
      <div className="mb-5 rounded-app border border-line bg-surface-2/50 px-4 py-3 text-sm leading-relaxed text-muted">
        <p>
          Capturar un saldo <span className="text-text">fija el ancla</span> en la fecha que
          elijas arriba: de ahí en adelante Kipu deriva el saldo sumándole lo que registres con
          fecha <span className="text-text">posterior</span> a ese día.
        </p>
        <p className="mt-2">
          Lo del mismo día —y lo de antes— se da por incluido en la cifra que capturas, que es la
          que traía tu banco en ese momento. Por eso un movimiento con fecha anterior al ancla no
          vuelve a mover el saldo: ya está contado ahí dentro. Sí cuenta como gasto en el
          presupuesto y en el análisis.
        </p>
        <p className="mt-2">
          Aplica a débito, efectivo, inversión y{" "}
          <span className="text-text">tarjetas de crédito</span> —su deuda también se deriva—. Un
          bien solo actualiza su valor, y un crédito o préstamo se mueve con los pagos que le
          registras.
        </p>
      </div>
      <SaldosForm accounts={accounts} />
    </div>
  );
}
