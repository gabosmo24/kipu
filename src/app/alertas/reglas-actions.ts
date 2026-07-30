"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { ES_CLASE } from "@/lib/alerta-reglas";

export type ReglaState = { ok: boolean; errors: string[] };

/**
 * Guarda (o apaga) la regla de una clase para un objetivo. Hay a lo más una por
 * clase y objetivo, así que configurar es editar: si ya existe, se actualiza.
 */
export async function guardarReglaAction(
  _prev: ReglaState,
  fd: FormData
): Promise<ReglaState> {
  const clase = String(fd.get("clase") ?? "");
  if (!ES_CLASE.has(clase)) return { ok: false, errors: ["Regla desconocida"] };

  const objetivo = String(fd.get("objetivo_id") ?? "").trim() || null;
  const activa = String(fd.get("activa") ?? "") === "1";
  const push = String(fd.get("push") ?? "") === "1";
  const dias = Math.min(60, Math.max(0, Math.trunc(Number(fd.get("dias_antes")) || 0)));
  const umbralRaw = Math.trunc(Number(fd.get("umbral_pct")) || 0);
  const umbral =
    clase === "tarjeta_uso" ? Math.min(100, Math.max(1, umbralRaw || 80)) : null;

  try {
    await query(
      `INSERT INTO alerta_reglas (clase, objetivo_id, dias_antes, umbral_pct, push, activa)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (usuario_id, clase, COALESCE(objetivo_id, ''))
       DO UPDATE SET dias_antes = EXCLUDED.dias_antes,
                     umbral_pct = EXCLUDED.umbral_pct,
                     push       = EXCLUDED.push,
                     activa     = EXCLUDED.activa`,
      [clase, objetivo, dias, umbral, push, activa]
    );
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidatePath("/alertas");
  revalidatePath("/finanzas/pagos");
  revalidatePath("/finanzas/cobrar");
  revalidatePath("/finanzas/tarjetas");
  revalidatePath("/", "layout");
  return { ok: true, errors: [] };
}
