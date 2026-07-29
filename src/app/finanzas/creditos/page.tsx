import PageHead from "@/components/ui/page-head";
import Link from "next/link";
import { Landmark } from "lucide-react";
import { getFinancialAccounts, getMonedaBase } from "@/lib/finanzas/queries";
import { money } from "@/lib/finanzas/dominio";
import SegmentedBar from "@/components/ui/segmented-bar";

export const dynamic = "force-dynamic";

export default async function CreditosPage() {
  const [accounts, base] = await Promise.all([getFinancialAccounts(), getMonedaBase()]);
  const creditos = accounts.filter((a) => a.kind === "loan");
  const deudaTotal = creditos.reduce((s, a) => s + a.balance_base, 0);

  if (creditos.length === 0) {
    return (
      <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
        No tienes créditos ni préstamos. Agrega uno desde “Resumen → Nueva cuenta”.
      </p>
    );
  }

  return (
    <div className="w-full">
      <PageHead icon={Landmark} title="Créditos" sub="Préstamos y su avance de pago." />
      <div className="mb-5 rounded-xl border border-line bg-surface p-4">
        <div className="text-xs text-muted">Deuda en créditos</div>
        <div className="mt-1 font-mono text-lg font-semibold text-danger">{money(deudaTotal, base)}</div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {creditos.map((a) => {
          const avance =
            a.installments_total && a.installments_paid != null
              ? a.installments_paid / a.installments_total
              : null;
          return (
            <Link
              key={a.id}
              href={`/finanzas/cuenta/${a.id}`}
              className="rounded-xl border border-line bg-surface p-4 transition-colors hover:border-accent"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Landmark size={18} className="text-accent" />
                  <div>
                    <div className="font-medium">{a.name}</div>
                    <div className="text-xs text-muted">{a.institution ?? ""}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-sm font-semibold text-danger">−{money(a.balance, a.currency)}</div>
                  {a.currency !== base && <div className="text-[11px] text-muted">≈ {money(a.balance_base, base)}</div>}
                </div>
              </div>

              {avance !== null && (
                <div className="mt-3">
                  <div className="mb-1 flex justify-between text-[11px] text-muted">
                    <span>Pagado {a.installments_paid}/{a.installments_total}</span>
                    <span>{Math.round(avance * 100)}%</span>
                  </div>
                  <SegmentedBar total={a.installments_total ?? 0} paid={a.installments_paid ?? 0} />
                </div>
              )}

              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
                {a.installment_amount && <span>Mensualidad {money(a.installment_amount, a.currency)}</span>}
                {a.next_due_date && <span>Próximo: {a.next_due_date}</span>}
                {a.interest_rate_cat != null && <span>CAT {a.interest_rate_cat}%</span>}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
