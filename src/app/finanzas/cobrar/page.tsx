import { getReceivables, getFinancialAccounts } from "@/lib/finanzas/queries";
import { mxn } from "@/lib/finanzas/dominio";
import CobrarForm from "@/components/finanzas/cobrar-form";
import CobrarItem from "@/components/finanzas/cobrar-item";
import BotonModal from "@/components/ui/boton-modal";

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
    <div className="w-full">
      <div className="mb-4 flex items-center justify-between gap-3">
        {receivables.length > 0 ? (
          <div>
            <div className="text-xs text-muted">Total por cobrar</div>
            <div className="font-mono text-lg font-semibold text-success">{mxn(total)}</div>
          </div>
        ) : (
          <span />
        )}
        <BotonModal label="Nuevo por cobrar" title="Nuevo por cobrar">
          {(close) => <CobrarForm onDone={close} />}
        </BotonModal>
      </div>

      {receivables.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Nadie te debe (o ya cobraste todo). Agrega uno con “Nuevo por cobrar”.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {receivables.map((r) => (
            <CobrarItem key={r.id} receivable={r} sources={sources} />
          ))}
        </ul>
      )}
    </div>
  );
}
