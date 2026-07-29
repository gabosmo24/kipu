"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";

export type EventoState = { ok: boolean; errors: string[] };

export async function agregarEventoAction(
  _prev: EventoState,
  fd: FormData
): Promise<EventoState> {
  const titulo = String(fd.get("titulo") ?? "").trim();
  const fecha = String(fd.get("fecha") ?? "").trim();
  const hora = String(fd.get("hora") ?? "").trim() || null;
  const lugar = String(fd.get("lugar") ?? "").trim() || null;
  const notas = String(fd.get("notas") ?? "").trim() || null;

  const errors: string[] = [];
  if (!titulo) errors.push("Título requerido");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) errors.push("Fecha requerida");
  if (errors.length) return { ok: false, errors };

  await query(
    `INSERT INTO agenda_eventos (titulo, fecha, hora, lugar, notas) VALUES ($1,$2,$3,$4,$5)`,
    [titulo, fecha, hora, lugar, notas]
  );
  revalidatePath("/agenda");
  revalidatePath("/calendario");
  return { ok: true, errors: [] };
}

export async function borrarEventoAction(id: number) {
  await query(`DELETE FROM agenda_eventos WHERE id = $1`, [id]);
  revalidatePath("/agenda");
  revalidatePath("/calendario");
}
