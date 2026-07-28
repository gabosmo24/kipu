import { NotebookPen } from "lucide-react";
import ModulePlaceholder from "@/components/module-placeholder";

export default function AgendaPage() {
  return (
    <ModulePlaceholder
      icon={NotebookPen}
      title="Agenda"
      description="Citas y compromisos."
    />
  );
}
