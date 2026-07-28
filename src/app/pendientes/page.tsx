import { ListTodo, Plus } from "lucide-react";
import { query } from "@/lib/db";
import { agregarPendiente } from "./actions";
import PendienteItem, { type Pendiente } from "@/components/pendiente-item";

// Lee de la BD en cada request: siempre datos frescos.
export const dynamic = "force-dynamic";

export default async function PendientesPage() {
  const pendientes = await query<Pendiente>(
    "SELECT id, titulo, hecho FROM pendientes ORDER BY hecho ASC, creado_en DESC"
  );

  const abiertos = pendientes.filter((p) => !p.hecho).length;

  return (
    <div className="max-w-2xl">
      <header className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <ListTodo size={24} className="text-accent" /> Pendientes
        </h1>
        <p className="mt-1 text-sm text-muted">
          {abiertos === 0
            ? "Sin pendientes abiertos."
            : `${abiertos} pendiente${abiertos === 1 ? "" : "s"} por hacer.`}
        </p>
      </header>

      <form action={agregarPendiente} className="mb-5 flex gap-2">
        <input
          name="titulo"
          placeholder="Agregar un pendiente…"
          autoComplete="off"
          className="flex-1 rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent"
        />
        <button
          type="submit"
          className="flex items-center gap-1.5 rounded-app bg-accent px-3.5 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover"
        >
          <Plus size={16} /> Agregar
        </button>
      </form>

      {pendientes.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
          Nada aún. Agrega tu primer pendiente arriba.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {pendientes.map((p) => (
            <PendienteItem key={p.id} pendiente={p} />
          ))}
        </ul>
      )}
    </div>
  );
}
