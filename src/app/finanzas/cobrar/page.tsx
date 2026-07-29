import { getReceivables, getFinancialAccounts } from "@/lib/finanzas/queries";
import { mxn } from "@/lib/finanzas/dominio";
import CobrarForm from "@/components/finanzas/cobrar-form";
import CobrarItem from "@/components/finanzas/cobrar-item";

export const dynamic = "force-dynamic";

export default async function CobrarPage() {
  const [receivables, accounts] = await Promise.all([
    getReceivables(),
    getFinancialAccounts(),
  ]);
  const sources = accounts
    .filter((a) => a.kind === "debit")
    .map((a) => ({ id: a.id, name: a.name }));
  const total = receivables.reduce((s, r) => s + r.amount, 0);

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_20rem] md:items-start">
      <div className="md:order-1">
        {receivables.length > 0 && (
          <div className="mb-4 rounded-xl border border-line bg-surface p-4">
            <div className="text-xs text-muted">Total por cobrar</div>
            <div className="mt-1 font-mono text-lg font-semibold text-success">{mxn(total)}</div>
          </div>
        )}
        {receivables.length === 0 ? (
          <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
            Nadie te debe (o ya cobraste todo). Agrega uno →
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {receivables.map((r) => (
              <CobrarItem key={r.id} receivable={r} sources={sources} />
            ))}
          </ul>
        )}
      </div>
      <div className="md:order-2 md:sticky md:top-6">
        <CobrarForm />
      </div>
    </div>
  );
}
