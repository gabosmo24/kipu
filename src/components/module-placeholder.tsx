import type { LucideIcon } from "lucide-react";
import { EstadoVacio } from "@/components/ui/paneles";

// Encabezado + estado vacío para módulos aún no construidos.
export default function ModulePlaceholder({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="w-full">
      <header className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Icon size={24} className="text-accent" /> {title}
        </h1>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </header>
      <EstadoVacio>
        Este módulo se construye pronto.
      </EstadoVacio>
    </div>
  );
}
