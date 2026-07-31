import PageHead from "@/components/ui/page-head";
import Link from "next/link";
import { CreditCard } from "lucide-react";
import {
  getFinancialAccounts,
  getInstallmentPlans,
  getMonedaBase,
  getFrentes,
  getResumenPagos,
} from "@/lib/finanzas/queries";
import { money, esLiquida } from "@/lib/finanzas/dominio";
import NuevaCuentaForm from "@/components/finanzas/nueva-cuenta-form";
import PagoGeneralForm from "@/components/finanzas/pago-general-form";
import BotonModal from "@/components/ui/boton-modal";

export const dynamic = "force-dynamic";

export default async function TarjetasPage() {
  const [accounts, plans, base, frentes, resumenPagos] = await Promise.all([
    getFinancialAccounts(),
    getInstallmentPlans(),
    getMonedaBase(),
    getFrentes(),
    getResumenPagos(),
  ]);
  const tarjetas = accounts.filter((a) => a.kind === "credit_card");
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
  const ldcUsada = deudaTotal;

  if (tarjetas.length === 0) {
    return (
      <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
        No tienes tarjetas de crédito. Agrega una desde “Resumen → Nueva cuenta”.
      </p>
    );
  }

  return (
    <div className="w-full">
      <PageHead icon={CreditCard} title="Tarjetas" sub="Tus tarjetas de crédito, uso de línea y vencimientos.">
        <BotonModal label="Registrar pago" title="Registrar pago" icon="out" variant="outline" wide>
          <PagoGeneralForm destinos={destinosPago} origenes={origenesPago} />
        </BotonModal>
        <NuevaCuentaForm frentes={frentes} kindInicial="credit_card" label="Nueva tarjeta" />
      </PageHead>
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="text-xs text-muted">Deuda en tarjetas</div>
          <div className="mt-1 font-mono text-lg font-semibold text-danger">{money(deudaTotal, base)}</div>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="text-xs text-muted">Línea usada</div>
          <div className="mt-1 font-mono text-lg font-semibold">
            {ldcTotal > 0 ? `${Math.round((ldcUsada / ldcTotal) * 100)}%` : "—"}
          </div>
          <div className="text-[11px] text-muted">{money(ldcUsada, base)} de {money(ldcTotal, base)}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {tarjetas.map((a) => {
          const uso = a.credit_limit ? Math.min(1, a.balance / a.credit_limit) : null;
          return (
            <Link
              key={a.id}
              href={`/finanzas/cuenta/${a.id}`}
              className="rounded-xl border border-line bg-surface p-4 transition-colors hover:border-accent"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CreditCard size={18} className="text-accent" />
                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-medium">{a.name}</span>
                      {a.account_mask && (
                        <span className="font-mono text-[11px] text-muted">
                          ····{a.account_mask}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted">{a.institution ?? ""}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-sm font-semibold text-danger">−{money(a.balance, a.currency)}</div>
                  {a.currency !== base && <div className="text-[11px] text-muted">≈ {money(a.balance_base, base)}</div>}
                </div>
              </div>

              {uso !== null && (
                <div className="mt-3">
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-[11px] text-muted">
                    <span className="shrink-0">
                      Uso de línea <span className="font-mono">{money(a.balance, a.currency)}</span>{" "}
                      ({Math.round(uso * 100)}%)
                    </span>
                    <span className="truncate">
                      Disponible:{" "}
                      <span className="font-mono">
                        {money((a.credit_limit ?? 0) - a.balance, a.currency)} de{" "}
                        {money(a.credit_limit ?? 0, a.currency)}
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                    <div className={`h-full rounded-full ${uso > 0.8 ? "bg-danger" : uso > 0.5 ? "bg-warning" : "bg-accent"}`} style={{ width: `${uso * 100}%` }} />
                  </div>
                </div>
              )}

              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
                {a.cut_day && <span>Corte día {a.cut_day}</span>}
                {a.due_day && <span>Pago día {a.due_day}</span>}
                {a.next_due_date && <span>Próximo: {a.next_due_date}{a.next_due_amount ? ` · ${money(a.next_due_amount, a.currency)}` : ""}</span>}
                {(msiPorCuenta.get(a.id) ?? 0) > 0 && <span className="text-accent">{msiPorCuenta.get(a.id)} MSI activos</span>}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
