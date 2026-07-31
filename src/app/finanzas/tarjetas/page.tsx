import PageHead from "@/components/ui/page-head";
import Link from "next/link";
import { CreditCard, Wallet } from "lucide-react";
import {
  getFinancialAccounts,
  getInstallmentPlans,
  getMonedaBase,
  getFrentes,
  getResumenPagos,
  getArchivedAccounts,
} from "@/lib/finanzas/queries";
import { money, esLiquida } from "@/lib/finanzas/dominio";
import type { FinancialAccount } from "@/lib/finanzas/types";
import type { Frente } from "@/components/finanzas/frente-select";
import { numeroTarjeta } from "@/lib/finanzas/tarjeta-estilos";
import NuevaCuentaForm from "@/components/finanzas/nueva-cuenta-form";
import PagoGeneralForm from "@/components/finanzas/pago-general-form";
import TarjetaPlastico from "@/components/finanzas/tarjeta-plastico";
import AccionesTarjeta from "@/components/finanzas/acciones-tarjeta";
import CuentasArchivadas from "@/components/finanzas/cuentas-archivadas";
import BotonModal from "@/components/ui/boton-modal";

export const dynamic = "force-dynamic";

/** Una tarjeta (de crédito o de débito) pintada como el plástico que es. */
function Plastico({
  a,
  base,
  msi,
  frentes,
}: {
  a: FinancialAccount;
  base: string;
  msi?: number;
  frentes: Frente[];
}) {
  const esCredito = a.kind === "credit_card";
  const uso = esCredito && a.credit_limit ? Math.min(1, a.balance / a.credit_limit) : null;

  return (
    <TarjetaPlastico kind={a.kind} colorA={a.color_a} colorB={a.color_b} metalico={a.metalico}>
      {/* Toda la tarjeta lleva al detalle; la paleta va por encima. */}
      <Link
        href={`/finanzas/cuenta/${a.id}?de=tarjetas`}
        aria-label={`Ver ${a.name}`}
        className="absolute inset-0 rounded-panel"
      />

      <div className="pointer-events-none relative flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {esCredito ? (
            <CreditCard size={18} className="shrink-0 text-slate-700" />
          ) : (
            <Wallet size={18} className="shrink-0 text-slate-700" />
          )}
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span className="truncate font-medium text-slate-900">{a.name}</span>
              {a.account_mask && (
                <span className="shrink-0 font-mono text-micro text-slate-600">
                  ····{a.account_mask}
                </span>
              )}
            </div>
            <div className="truncate text-xs text-slate-600">{a.institution ?? ""}</div>
          </div>
        </div>
        <AccionesTarjeta account={a} frentes={frentes} />
      </div>

      {/* El número, como en la tarjeta física. */}
      <div className="pointer-events-none relative mt-4 font-mono text-base tracking-[0.18em] text-slate-700">
        {numeroTarjeta(a.account_mask)}
      </div>

      {uso !== null && (
        <div className="pointer-events-none relative mt-auto">
          {/* Versión corta: el ancho de la tarjeta es fijo y el saldo ya va
              abajo, así que el detalle largo solo se cortaría. */}
          <div className="mb-1 flex items-baseline justify-between gap-2 text-micro text-slate-600">
            <span className="shrink-0">Uso {Math.round(uso * 100)}%</span>
            <span className="truncate">
              Disponible{" "}
              <span className="font-mono">
                {money((a.credit_limit ?? 0) - a.balance, a.currency)}
              </span>
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-black/10">
            <div
              className={`h-full rounded-full ${
                uso > 0.8 ? "bg-rose-700" : uso > 0.5 ? "bg-amber-600" : "bg-slate-700"
              }`}
              style={{ width: `${uso * 100}%` }}
            />
          </div>
        </div>
      )}

      <div
        className={`pointer-events-none relative flex items-end justify-between gap-2 ${
          uso === null ? "mt-auto" : "mt-2"
        }`}
      >
        <div className="min-w-0 truncate text-micro text-slate-600">
          {[
            a.cut_day ? `Corte ${a.cut_day}` : null,
            a.due_day ? `Pago ${a.due_day}` : null,
            (msi ?? 0) > 0 ? `${msi} MSI` : null,
            !esCredito ? (a.derived ? "Saldo derivado" : "Saldo capturado") : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
        <div className="shrink-0 text-right">
          <div
            className={`font-mono text-sm font-semibold ${
              esCredito ? "text-rose-700" : "text-slate-900"
            }`}
          >
            {esCredito ? "−" : ""}
            {money(a.balance, a.currency)}
          </div>
          {a.currency !== base && (
            <div className="text-micro text-slate-600">≈ {money(a.balance_base, base)}</div>
          )}
        </div>
      </div>
    </TarjetaPlastico>
  );
}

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
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          No tienes tarjetas ni cuentas de débito. Agrega la primera con “Nueva tarjeta”.
        </p>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-panel border border-line bg-surface p-4">
              <div className="text-xs text-muted">Deuda en tarjetas</div>
              <div className="mt-1 font-mono text-lg font-semibold text-danger">
                {money(deudaTotal, base)}
              </div>
            </div>
            <div className="rounded-panel border border-line bg-surface p-4">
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
            </div>
            <div className="rounded-panel border border-line bg-surface p-4">
              <div className="text-xs text-muted">En débito</div>
              <div className="mt-1 font-mono text-lg font-semibold text-success">
                {money(enDebito, base)}
              </div>
            </div>
          </div>

          {tarjetas.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-2 text-sm font-semibold text-muted">Tarjetas de crédito</h2>
              <div className="rejilla-tarjetas">
                {tarjetas.map((a) => (
                  <Plastico key={a.id} a={a} base={base} msi={msiPorCuenta.get(a.id)} frentes={frentes} />
                ))}
              </div>
            </section>
          )}

          {debitos.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-2 text-sm font-semibold text-muted">Débito</h2>
              <div className="rejilla-tarjetas">
                {debitos.map((a) => (
                  <Plastico key={a.id} a={a} base={base} frentes={frentes} />
                ))}
              </div>
            </section>
          )}

          {archivadasAqui.length > 0 && <CuentasArchivadas cuentas={archivadasAqui} />}
        </>
      )}
    </div>
  );
}
