import { Wallet } from "lucide-react";
import FinanzasTabs from "@/components/finanzas/finanzas-tabs";
import CaptureFab from "@/components/finanzas/capture-fab";
import { getFinancialAccounts } from "@/lib/finanzas/queries";

export default async function FinanzasLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const accounts = await getFinancialAccounts();
  return (
    <div className="max-w-4xl">
      <h1 className="mb-4 flex items-center gap-2 text-2xl font-semibold">
        <Wallet size={24} className="text-accent" /> Finanzas
      </h1>
      <FinanzasTabs />
      {children}
      <CaptureFab accounts={accounts} />
    </div>
  );
}
