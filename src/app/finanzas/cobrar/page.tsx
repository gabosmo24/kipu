import { getReceivables, getFinancialAccounts } from "@/lib/finanzas/queries";
import { mxn } from "@/lib/finanzas/dominio";
import CobrarForm from "@/components/finanzas/cobrar-form";
import CobrarItem from "@/components/finanzas/cobrar-item";
import BotonModal from "@/components/ui/boton-modal";
import PageHead from "@/components/ui/page-head";
import { HandCoins } from "lucide-react";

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
      <PageHead icon={HandCoins} title="Por cobrar" sub={receivables.length > 0 ? `Total por cobrar: ${mxn(total)}` : "Lo que te deben."}>
        <BotonModal label="Nuevo por cobrar" title="Nuevo por cobrar"><CobrarForm/></BotonModal>
      </PageHead>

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
