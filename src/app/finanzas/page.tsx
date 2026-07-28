import { Wallet } from "lucide-react";
import ModulePlaceholder from "@/components/module-placeholder";

export default function FinanzasPage() {
  return (
    <ModulePlaceholder
      icon={Wallet}
      title="Finanzas"
      description="Ingresos, gastos y balance."
    />
  );
}
