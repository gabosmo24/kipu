import Link from "next/link";
import { ListTodo } from "lucide-react";
import { getProyectos, getTareas } from "@/lib/tareas";
import { todayMx } from "@/lib/finanzas/dominio";
import TareaItem from "@/components/pendientes/tarea-item";
import TareaForm from "@/components/pendientes/tarea-form";
import ProyectoForm from "@/components/pendientes/proyecto-form";
import BotonModal from "@/components/ui/boton-modal";
import BorrarProyectoBoton from "@/components/pendientes/borrar-proyecto-boton";

export const dynamic = "force-dynamic";

export default async function PendientesPage({
  searchParams,
}: {
  searchParams: Promise<{ proyecto?: string }>;
}) {
  const sp = await searchParams;
  const proyectoSel = sp.proyecto;
  const [proyectos, tareas] = await Promise.all([getProyectos(), getTareas(proyectoSel)]);
  const hoy = todayMx();

  const abiertas = tareas.filter((t) => t.estado === "abierta");
  const hechas = tareas.filter((t) => t.estado === "hecha");
  const proyectoActivo = proyectos.find((p) => p.id === proyectoSel);

  return (
    <div className="w-full">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <ListTodo size={24} className="text-accent" /> Pendientes
          </h1>
          <p className="mt-1 text-sm text-muted">
            {abiertas.length === 0 ? "Sin pendientes abiertos." : `${abiertas.length} por hacer.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <BotonModal label="Nuevo proyecto" title="Nuevo proyecto" variant="outline">
            {(close) => <ProyectoForm onDone={close} />}
          </BotonModal>
          <BotonModal label="Nuevo pendiente" title="Nuevo pendiente" wide>
            {(close) => <TareaForm proyectos={proyectos} proyectoInicial={proyectoSel} onDone={close} />}
          </BotonModal>
        </div>
      </header>

      {/* Filtro por proyecto */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Link
          href="/pendientes"
          className={`rounded-full border px-3 py-1 text-sm transition-colors ${
            !proyectoSel ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-text"
          }`}
        >
          Todos
        </Link>
        {proyectos.map((p) => (
          <Link
            key={p.id}
            href={`/pendientes?proyecto=${p.id}`}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors ${
              proyectoSel === p.id ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-text"
            }`}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
            {p.nombre}
            {p.abiertas > 0 && <span className="text-xs opacity-70">{p.abiertas}</span>}
          </Link>
        ))}
        {proyectoActivo && <BorrarProyectoBoton id={proyectoActivo.id} nombre={proyectoActivo.nombre} />}
      </div>

      {tareas.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Nada aún. Agrega tu primer pendiente con “Nuevo pendiente”.
        </p>
      ) : (
        <div className="space-y-6">
          {abiertas.length > 0 && (
            <section>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Por hacer</h2>
              <ul className="flex flex-col gap-2">
                {abiertas.map((t) => (
                  <TareaItem key={t.id} tarea={t} proyectos={proyectos} hoy={hoy} />
                ))}
              </ul>
            </section>
          )}
          {hechas.length > 0 && (
            <section>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Completadas</h2>
              <ul className="flex flex-col gap-2">
                {hechas.map((t) => (
                  <TareaItem key={t.id} tarea={t} proyectos={proyectos} hoy={hoy} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
