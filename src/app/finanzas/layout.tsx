import { Wallet } from "lucide-react";
import FinanzasTabs from "@/components/finanzas/finanzas-tabs";

export default function FinanzasLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="max-w-4xl">
      <h1 className="mb-4 flex items-center gap-2 text-2xl font-semibold">
        <Wallet size={24} className="text-accent" /> Finanzas
      </h1>
      <FinanzasTabs />
      {children}
    </div>
  );
}
