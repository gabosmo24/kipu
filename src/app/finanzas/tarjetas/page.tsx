import PageHead from "@/components/ui/page-head";
import { CreditCard } from "lucide-react";
import {
  getFinancialAccounts,
  getInstallmentPlans,
  getMonedaBase,
  getFrentes,
  getResumenPagos,
  getArchivedAccounts,
} from "@/lib/finanzas/queries";
import { money, esLiquida } from "@/lib/finanzas/dominio";
import NuevaCuentaForm from "@/components/finanzas/nueva-cuenta-form";
import PagoGeneralForm from "@/components/finanzas/pago-general-form";
import CuentasArchivadas from "@/components/finanzas/cuentas-archivadas";
import BotonModal from "@/components/ui/boton-modal";
import { EstadoVacio, Tarjeta } from "@/components/ui/paneles";
import { Kpi } from "@/components/ui/bloque-datos";
import RejillaOrdenable from "@/components/finanzas/rejilla-ordenable";
import Plastico from "@/components/finanzas/plastico";

export const dynamic = "force-dynamic";

export default async function TarjetasPage() {
  const [accounts, plans, base, frentes, resumenPagos, archivadas] = await Promise.all([
    getFinancialAccounts(),
    getInstallmentPlans(),
    getMonedaBase(),
    getFrentes(),
    getResumenPagos(),
    getArchivedAccounts(),
  ]);
  // Solo los plásticos archivados: aquí no pintan los créditos ni los bienes.
  const archivadasAqui = archivadas.filter(
    (a) => a.kind === "credit_card" || a.kind === "debit"
  );
  const tarjetas = accounts.filter((a) => a.kind === "credit_card");
  const debitos = accounts.filter((a) => a.kind === "debit");
  const msiPorCuenta = new Map<string, number>();
  for (const p of plans) {
    if (!p.account_id) continue;
    const rem = p.installments_total - p.installments_paid;
    if (rem > 0) msiPorCuenta.set(p.account_id, (msiPorCuenta.get(p.account_id) ?? 0) + 1);
  }

  const destinosPago = resumenPagos.filter((r) => r.kind === "credit_card");
  const origenesPago = accounts
    .filter((a) => esLiquida(a.kind))
    .sort((x, y) => y.balance - x.balance)
    .map((a) => ({ id: a.id, name: a.name, balance: a.balance }));

  const deudaTotal = tarjetas.reduce((s, a) => s + a.balance_base, 0);
  const ldcTotal = tarjetas.reduce((s, a) => s + (a.credit_limit ?? 0) * a.rate_base, 0);
  const enDebito = debitos.reduce((s, a) => s + a.balance_base, 0);
  // Se topa en 1: una tarjeta sobregirada no debe pintar la barra fuera de su
  // caja. El monto de abajo sí muestra el exceso.
  const usoTotal = ldcTotal > 0 ? Math.min(1, deudaTotal / ldcTotal) : null;

  const alta = (
    <NuevaCuentaForm
      frentes={frentes}
      kindInicial="credit_card"
      label="Nueva tarjeta"
      kinds={["credit_card", "debit"]}
    />
  );

  return (
    <div className="w-full">
      <PageHead
        icon={CreditCard}
        title="Tarjetas"
        sub="Tus plásticos: crédito y débito, con su uso de línea y vencimientos."
      >
        {destinosPago.length > 0 && (
          <BotonModal label="Registrar pago" title="Registrar pago" icon="out" variant="outline" wide>
            <PagoGeneralForm destinos={destinosPago} origenes={origenesPago} />
          </BotonModal>
        )}
        {alta}
      </PageHead>

      {tarjetas.length === 0 && debitos.length === 0 ? (
        <EstadoVacio>
          No tienes tarjetas ni cuentas de débito. Agrega la primera con “Nueva tarjeta”.
        </EstadoVacio>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Kpi label="Deuda en tarjetas" value={money(deudaTotal, base)} tone="danger" />
            <Tarjeta>
              <div className="text-xs text-muted">Línea usada</div>
              {/* Barra al lado del porcentaje, con los montos encima: apilarla
                  debajo sumaba un renglón y estos tres recuadros comparten
                  altura, así que crecía la fila entera. */}
              <div className="mt-1 flex items-end gap-3">
                <span className="shrink-0 font-mono text-lg font-semibold leading-none">
                  {usoTotal !== null ? `${Math.round(usoTotal * 100)}%` : "—"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="mb-1 block truncate text-right text-micro text-muted">
                    {money(deudaTotal, base)} de {money(ldcTotal, base)}
                  </span>
                  {usoTotal !== null && (
                    <span className="block h-1.5 overflow-hidden rounded-full bg-surface-2">
                      {/* Mismos cortes de color que la barra de cada tarjeta: si
                          aquí el 85% se viera tranquilo y allá en rojo, el
                          resumen contradiría al detalle. */}
                      <span
                        className={`block h-full rounded-full ${
                          usoTotal > 0.8 ? "bg-danger" : usoTotal > 0.5 ? "bg-warning" : "bg-accent"
                        }`}
                        style={{ width: `${Math.max(usoTotal * 100, 1.5)}%` }}
                      />
                    </span>
                  )}
                </span>
              </div>
            </Tarjeta>
            <Kpi label="En débito" value={money(enDebito, base)} tone="success" />
          </div>

          {tarjetas.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-2 text-sm font-semibold text-muted">Tarjetas de crédito</h2>
              <RejillaOrdenable
                className="rejilla-tarjetas"
                tarjetas={tarjetas.map((a) => ({
                  id: a.id,
                  nodo: (
                    <Plastico
                      account={a}
                      base={base}
                      msi={msiPorCuenta.get(a.id)}
                      frentes={frentes}
                      de="tarjetas"
                    />
                  ),
                }))}
              />
            </section>
          )}

          {debitos.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-2 text-sm font-semibold text-muted">Débito</h2>
              <RejillaOrdenable
                className="rejilla-tarjetas"
                tarjetas={debitos.map((a) => ({
                  id: a.id,
                  nodo: <Plastico account={a} base={base} frentes={frentes} de="tarjetas" />,
                }))}
              />
            </section>
          )}

          {archivadasAqui.length > 0 && <CuentasArchivadas cuentas={archivadasAqui} />}
        </>
      )}
    </div>
  );
}
