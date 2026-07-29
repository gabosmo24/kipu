import { ListTodo } from "lucide-react";
import { query } from "@/lib/db";
import PendienteItem, { type Pendiente } from "@/components/pendiente-item";
import AgregarPendienteBoton from "@/components/pendientes/agregar-pendiente-boton";

// Lee de la BD en cada request: siempre datos frescos.
export const dynamic = "force-dynamic";

export default async function PendientesPage() {
  const pendientes = await query<Pendiente>(
    "SELECT id, titulo, hecho FROM pendientes ORDER BY hecho ASC, creado_en DESC"
  );

  const abiertos = pendientes.filter((p) => !p.hecho).length;

  return (
    <div className="w-full">
      <header className="mb-6 flex items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <ListTodo size={24} className="text-accent" /> Pendientes
          </h1>
          <p className="mt-1 text-sm text-muted">
            {abiertos === 0
              ? "Sin pendientes abiertos."
              : `${abiertos} pendiente${abiertos === 1 ? "" : "s"} por hacer.`}
          </p>
        </div>
        <AgregarPendienteBoton label="Nuevo pendiente" variant="button" />
      </header>

      {pendientes.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
          Nada aún. Agrega tu primer pendiente con “Nuevo pendiente”.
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
