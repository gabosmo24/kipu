"use client";

import { createContext, useContext } from "react";

export type ProyectoOpcion = { id: string; nombre: string; color: string };

// La lista de proyectos se resuelve en el layout raíz y baja por contexto, para
// que el formulario de agenda la tenga desde cualquier pantalla.
const Ctx = createContext<ProyectoOpcion[]>([]);

export function ProyectosProvider({
  proyectos,
  children,
}: {
  proyectos: ProyectoOpcion[];
  children: React.ReactNode;
}) {
  return <Ctx.Provider value={proyectos}>{children}</Ctx.Provider>;
}

export function useProyectosAgenda(): ProyectoOpcion[] {
  return useContext(Ctx);
}
