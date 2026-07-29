import type { LucideIcon } from "lucide-react";

// Encabezado de página: título con ícono, subtítulo y acciones a la derecha.
export default function PageHead({
  icon: Icon,
  title,
  sub,
  children,
}: {
  icon: LucideIcon;
  title: string;
  sub?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3 anim-in">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Icon size={24} className="text-accent" /> {title}
        </h1>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}
