import CaptureFab from "@/components/finanzas/capture-fab";
import { getFinancialAccounts } from "@/lib/finanzas/queries";

// La navegación de Finanzas vive en la barra lateral (grupos), no en pestañas.
export default async function FinanzasLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const accounts = await getFinancialAccounts();
  return (
    <div className="w-full">
      {children}
      <CaptureFab accounts={accounts} />
    </div>
  );
}
