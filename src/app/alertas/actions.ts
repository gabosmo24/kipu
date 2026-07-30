"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";

function revalidar() {
  revalidatePath("/alertas");
  revalidatePath("/", "layout"); // el contador de la barra lateral
}

export async function marcarLeidaAction(id: number, leida: boolean) {
  await query(`UPDATE alertas SET leida_en = $1 WHERE id = $2`, [
    leida ? new Date().toISOString() : null,
    id,
  ]);
  revalidar();
}

/** Marca todo lo que se está viendo; si hay filtro, solo ese tipo. */
export async function marcarTodasLeidasAction(tipo?: string) {
  if (tipo) {
    await query(
      `UPDATE alertas SET leida_en = now() WHERE leida_en IS NULL AND tipo = $1`,
      [tipo]
    );
  } else {
    await query(`UPDATE alertas SET leida_en = now() WHERE leida_en IS NULL`);
  }
  revalidar();
}

export async function borrarAlertaAction(id: number) {
  await query(`DELETE FROM alertas WHERE id = $1`, [id]);
  revalidar();
}
