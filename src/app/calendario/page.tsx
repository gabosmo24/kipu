import { CalendarDays } from "lucide-react";
import ModulePlaceholder from "@/components/module-placeholder";

export default function CalendarioPage() {
  return (
    <ModulePlaceholder
      icon={CalendarDays}
      title="Calendario"
      description="Vista mensual de todo lo agendado."
    />
  );
}
