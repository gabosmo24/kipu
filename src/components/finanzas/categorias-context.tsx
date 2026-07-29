"use client";

import { createContext, useContext, useMemo } from "react";
import { CATEGORIAS, type Categoria } from "@/lib/finanzas/dominio";

// El catálogo (base + las categorías propias del usuario) se resuelve en el
// layout raíz y baja por contexto, para que cualquier selector lo tenga sin
// pasarlo por props en cada pantalla.
const Ctx = createContext<Categoria[]>(CATEGORIAS);

export function CategoriasProvider({
  categorias,
  children,
}: {
  categorias: Categoria[];
  children: React.ReactNode;
}) {
  return <Ctx.Provider value={categorias}>{children}</Ctx.Provider>;
}

export function useCategorias(): Categoria[] {
  return useContext(Ctx);
}

export function useCategoriaMap(): Map<string, Categoria> {
  const cats = useCategorias();
  return useMemo(() => new Map(cats.map((c) => [c.key, c])), [cats]);
}
