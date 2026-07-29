import Link from "next/link";
import { FolderKanban, ArrowRight } from "lucide-react";
import { getProyectos, getTareas } from "@/lib/tareas";
import ProyectoForm from "@/components/pendientes/proyecto-form";
import BorrarProyectoBoton from "@/components/pendientes/borrar-proyecto-boton";
import BotonModal from "@/components/ui/boton-modal";
import PageHead from "@/components/ui/page-head";

export const dynamic = "force-dynamic";

export default async function ProyectosPage() {
  const [proyectos, tareas] = await Promise.all([getProyectos(), getTareas()]);

  // Progreso por proyecto (tareas raíz).
  const stats = new Map<string, { total: number; hechas: number }>();
  for (const t of tareas) {
    if (!t.proyecto_id) continue;
    const s = stats.get(t.proyecto_id) ?? { total: 0, hechas: 0 };
    s.total++;
    if (t.estado === "hecha") s.hechas++;
    stats.set(t.proyecto_id, s);
  }

  return (
    <div className="w-full">
      <PageHead
        icon={FolderKanban}
        title="Proyectos"
        sub="Agrupa tus pendientes por proyecto y sigue su avance."
      >
        <BotonModal label="Nuevo proyecto" title="Nuevo proyecto">
          <ProyectoForm />
        </BotonModal>
      </PageHead>

      {proyectos.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Sin proyectos. Crea el primero con “Nuevo proyecto”.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 stagger sm:grid-cols-2 lg:grid-cols-3">
          {proyectos.map((p) => {
            const s = stats.get(p.id) ?? { total: 0, hechas: 0 };
            const pct = s.total > 0 ? s.hechas / s.total : 0;
            return (
              <div key={p.id} className="group rounded-xl border border-line bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: p.color }} />
                    <div className="min-w-0">
                      <div className="truncate font-medium">{p.nombre}</div>
                      <div className="text-xs text-muted">
                        {p.abiertas > 0 ? `${p.abiertas} por hacer` : "Sin pendientes abiertos"}
                      </div>
                    </div>
                  </div>
                  <BorrarProyectoBoton id={p.id} nombre={p.nombre} compacto />
                </div>

                {s.total > 0 && (
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-[11px] text-muted">
                      <span>
                        {s.hechas}/{s.total} completadas
                      </span>
                      <span>{Math.round(pct * 100)}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${pct * 100}%` }} />
                    </div>
                  </div>
                )}

                {p.fecha_objetivo && (
                  <div className="mt-2 text-[11px] text-muted">Objetivo: {p.fecha_objetivo}</div>
                )}

                <Link
                  href={`/pendientes?proyecto=${p.id}`}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-accent"
                >
                  Ver pendientes
                  <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
