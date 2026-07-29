// Catálogo de categorías = base (dominio.ts) + las que agrega el usuario desde
// Presupuesto, − las que decidió ocultar. Vive aparte de dominio.ts porque toca
// la BD (solo servidor).

import { query } from "@/lib/db";
import { CATEGORIAS, CATEGORIAS_SISTEMA, type Categoria, type Grupo } from "./dominio";

/** Categorías base que nunca se ocultan: son el destino por defecto. */
export const CATEGORIAS_FIJAS = new Set(["otros", "traspaso"]);

type Fila = { key: string; label: string; grupo: string; tone: string; oculta: boolean };

async function filas(incluirArchivadas = false): Promise<Fila[]> {
  try {
    return await query<Fila>(
      `SELECT key, label, grupo, tone, oculta FROM categorias_usuario
       ${incluirArchivadas ? "" : "WHERE archived_at IS NULL"}
       ORDER BY sort ASC, label ASC`
    );
  } catch {
    // Tabla aún sin migrar → solo catálogo base.
    return [];
  }
}

/** Catálogo completo, con las propias insertadas al final de su grupo. */
export async function getCategorias(): Promise<Categoria[]> {
  const rows = await filas();
  if (rows.length === 0) return CATEGORIAS;

  const ocultas = new Set(rows.filter((r) => r.oculta).map((r) => r.key));
  const propias: Categoria[] = rows
    .filter((r) => !r.oculta)
    .map((r) => ({
      key: r.key,
      label: r.label,
      grupo: r.grupo as Grupo,
      tone: r.tone === "in" ? "in" : "out",
      propia: true,
    }));
  const base = CATEGORIAS.filter((c) => !ocultas.has(c.key) || CATEGORIAS_FIJAS.has(c.key));

  const out: Categoria[] = [];
  for (const g of [...new Set([...base, ...propias].map((c) => c.grupo))]) {
    out.push(...base.filter((c) => c.grupo === g && c.key !== "traspaso"));
    out.push(...propias.filter((c) => c.grupo === g));
  }
  // "traspaso" siempre al final: es interno y se excluye de analítica.
  out.push(...CATEGORIAS.filter((c) => c.key === "traspaso"));
  return out;
}

/** Categorías base que el usuario quitó de sus listas (para poder regresarlas). */
export async function getCategoriasOcultas(): Promise<Categoria[]> {
  const rows = await filas();
  const ocultas = new Set(rows.filter((r) => r.oculta).map((r) => r.key));
  return CATEGORIAS.filter((c) => ocultas.has(c.key) && !CATEGORIAS_FIJAS.has(c.key));
}

/** Mapa para ETIQUETAR: incluye también las ocultas, para que un movimiento
 *  viejo no pierda su nombre por haber quitado la fila del presupuesto. */
export async function getCategoriaMap(): Promise<Map<string, Categoria>> {
  // Incluye las archivadas: un movimiento viejo no debe perder su etiqueta
  // porque se quitó la categoría de las listas.
  const rows = await filas(true);
  const map = new Map<string, Categoria>(
    [...CATEGORIAS, ...CATEGORIAS_SISTEMA].map((c) => [c.key, c])
  );
  for (const r of rows) {
    if (r.oculta) continue;
    map.set(r.key, {
      key: r.key,
      label: r.label,
      grupo: r.grupo as Grupo,
      tone: r.tone === "in" ? "in" : "out",
      propia: true,
    });
  }
  return map;
}
