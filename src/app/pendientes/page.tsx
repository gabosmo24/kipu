import Link from "next/link";
import { ListTodo, List, LayoutGrid, Tag } from "lucide-react";
import { getEtiquetas, getProyectos, getTareas } from "@/lib/tareas";
import { getFinancialAccounts } from "@/lib/finanzas/queries";
import { todayMx, esCredito, esPrestamo } from "@/lib/finanzas/dominio";
import TareaItem from "@/components/pendientes/tarea-item";
import TareaForm from "@/components/pendientes/tarea-form";
import TareasKanban from "@/components/pendientes/tareas-kanban";
import BotonModal from "@/components/ui/boton-modal";

export const dynamic = "force-dynamic";

export default async function PendientesPage({
  searchParams,
}: {
  searchParams: Promise<{ proyecto?: string; vista?: string; etiqueta?: string }>;
}) {
  const sp = await searchParams;
  const proyectoSel = sp.proyecto;
  const etiquetaSel = /^\d+$/.test(sp.etiqueta ?? "") ? Number(sp.etiqueta) : undefined;
  const kanban = sp.vista === "kanban";
  const [proyectos, tareas, cuentasFull, etiquetas] = await Promise.all([
    getProyectos(),
    getTareas(proyectoSel, etiquetaSel),
    getFinancialAccounts(),
    getEtiquetas(),
  ]);
  // Candidatas a bloquear: cualquier pendiente abierto, no solo los del filtro
  // vigente, porque una dependencia puede vivir en otro proyecto.
  const todas = proyectoSel || etiquetaSel ? await getTareas() : tareas;
  const candidatas = todas
    .filter((t) => t.estado === "abierta")
    .map((t) => ({ id: t.id, titulo: t.titulo }));
  // Cuentas y tarjetas disponibles para registrar el pago de un pendiente.
  const cuentas = cuentasFull
    .filter((a) => !esCredito(a.kind) && !esPrestamo(a.kind))
    .map((a) => ({ id: a.id, name: a.name, kind: a.kind, currency: a.currency, balance: a.balance }));
  const hoy = todayMx();

  const abiertas = tareas.filter((t) => t.estado === "abierta");
  const hechas = tareas.filter((t) => t.estado === "hecha");

  // Cambiar una cosa conserva las otras dos (proyecto, etiqueta y vista).
  const href = (cambio: { proyecto?: string; etiqueta?: number; vista?: "lista" | "kanban" }) => {
    const proyecto = "proyecto" in cambio ? cambio.proyecto : proyectoSel;
    const etiqueta = "etiqueta" in cambio ? cambio.etiqueta : etiquetaSel;
    const vista = "vista" in cambio ? cambio.vista : kanban ? "kanban" : "lista";
    const p = new URLSearchParams();
    if (proyecto) p.set("proyecto", proyecto);
    if (etiqueta) p.set("etiqueta", String(etiqueta));
    if (vista === "kanban") p.set("vista", "kanban");
    const qs = p.toString();
    return qs ? `/pendientes?${qs}` : "/pendientes";
  };
  const hrefProyecto = (id?: string) => href({ proyecto: id });
  const hrefVista = (v: "lista" | "kanban") => href({ vista: v });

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
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-app bg-surface-2 p-1">
            <Link
              href={hrefVista("lista")}
              className={`inline-flex items-center gap-1.5 rounded-chip px-2.5 py-1 text-sm font-medium transition-colors ${
                !kanban ? "bg-surface text-text shadow-reposo" : "text-muted"
              }`}
            >
              <List size={14} /> Lista
            </Link>
            <Link
              href={hrefVista("kanban")}
              className={`inline-flex items-center gap-1.5 rounded-chip px-2.5 py-1 text-sm font-medium transition-colors ${
                kanban ? "bg-surface text-text shadow-reposo" : "text-muted"
              }`}
            >
              <LayoutGrid size={14} /> Tablero
            </Link>
          </div>
          <BotonModal label="Nuevo pendiente" title="Nuevo pendiente" wide>
            <TareaForm
              proyectos={proyectos}
              proyectoInicial={proyectoSel}
              etiquetasDisponibles={etiquetas}
              candidatas={candidatas}
            />
          </BotonModal>
        </div>
      </header>

      {/* Filtro por proyecto */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Link
          href={hrefProyecto()}
          className={`rounded-full border px-3 py-1 text-sm transition-colors ${
            !proyectoSel ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-text"
          }`}
        >
          Todos
        </Link>
        {proyectos.map((p) => (
          <Link
            key={p.id}
            href={hrefProyecto(p.id)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors ${
              proyectoSel === p.id ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-text"
            }`}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
            {p.nombre}
            {p.abiertas > 0 && <span className="text-xs opacity-70">{p.abiertas}</span>}
          </Link>
        ))}
      </div>

      {/* Filtro por etiqueta */}
      {etiquetas.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-1.5">
          <Tag size={13} className="text-muted" />
          {etiquetas.map((e) => {
            const activa = etiquetaSel === e.id;
            return (
              <Link
                key={e.id}
                href={href({ etiqueta: activa ? undefined : e.id })}
                className="rounded-full px-2 py-0.5 text-xs font-medium transition-opacity hover:opacity-100"
                style={{
                  backgroundColor: `${e.color}${activa ? "33" : "14"}`,
                  color: e.color,
                  opacity: activa ? 1 : 0.75,
                  outline: activa ? `1px solid ${e.color}` : undefined,
                }}
              >
                {e.nombre}
                {e.abiertas > 0 && <span className="ml-1 opacity-70">{e.abiertas}</span>}
              </Link>
            );
          })}
        </div>
      )}

      {tareas.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Nada aún. Agrega tu primer pendiente con “Nuevo pendiente”.
        </p>
      ) : kanban ? (
        <TareasKanban
          tareas={tareas}
          proyectos={proyectos}
          hoy={hoy}
          cuentas={cuentas}
          etiquetasDisponibles={etiquetas}
          candidatas={candidatas}
        />
      ) : (
        <div className="space-y-6">
          {abiertas.length > 0 && (
            <section>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Por hacer</h2>
              <ul className="flex flex-col gap-2">
                {abiertas.map((t) => (
                  <TareaItem
                    key={t.id}
                    tarea={t}
                    proyectos={proyectos}
                    hoy={hoy}
                    cuentas={cuentas}
                    etiquetasDisponibles={etiquetas}
                    candidatas={candidatas}
                  />
                ))}
              </ul>
            </section>
          )}
          {hechas.length > 0 && (
            <section>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Completadas</h2>
              <ul className="flex flex-col gap-2">
                {hechas.map((t) => (
                  <TareaItem
                    key={t.id}
                    tarea={t}
                    proyectos={proyectos}
                    hoy={hoy}
                    cuentas={cuentas}
                    etiquetasDisponibles={etiquetas}
                    candidatas={candidatas}
                  />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
