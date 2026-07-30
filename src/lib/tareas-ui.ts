// Helpers de pendientes que usan tanto el servidor como los componentes de
// cliente. Sin dependencias de BD: importar `tareas.ts` desde el cliente
// arrastraría `db.ts` (y con él `next/headers`) al bundle del navegador.

/** true si algo de lo que depende la tarea sigue sin hacerse. */
export function estaBloqueada(t: {
  estado: string;
  depende_de: Array<{ estado: string }>;
}): boolean {
  return t.estado === "abierta" && t.depende_de.some((d) => d.estado === "abierta");
}
