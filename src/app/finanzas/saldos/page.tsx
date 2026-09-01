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
      {/* Cómo funciona el ancla, dicho aquí y no solo en el código: qué cuenta
          y qué no después de capturar un saldo no se adivina, y sin explicarlo
          un movimiento que no mueve el saldo se lee como que se perdió. */}
      <div className="mb-5 rounded-app border border-line bg-surface-2/50 px-4 py-3 text-sm leading-relaxed text-muted">
        <p>
          Capturar un saldo <span className="text-text">fija el ancla</span>: cuánto había y en
          qué momento. De ahí en adelante Kipu deriva el saldo sumándole lo que registres{" "}
          <span className="text-text">después de ese momento</span> — lo de ese mismo día
          incluido. Puedes capturar el saldo en la mañana y seguir anotando compras el resto del
          día: todas cuentan.
        </p>
        <p className="mt-2">
          Lo que ya estaba anotado cuando capturaste, y todo lo de fecha anterior, no vuelve a
          mover el saldo: ya está dentro de esa cifra, que es la que traía tu banco en ese
          momento. Sigue contando como gasto en el presupuesto y en el análisis; lo único que no
          hace es moverte el saldo dos veces.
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
