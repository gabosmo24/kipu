import type { LucideIcon } from "lucide-react";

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
    <div className="max-w-2xl">
      <header className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Icon size={24} className="text-accent" /> {title}
        </h1>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </header>
      <p className="rounded-app border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
        Este módulo se construye pronto.
      </p>
    </div>
  );
}
