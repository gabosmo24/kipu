"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";

export async function agregarPendiente(formData: FormData) {
  const titulo = String(formData.get("titulo") ?? "").trim();
  if (!titulo) return;
  await query("INSERT INTO pendientes (titulo) VALUES ($1)", [titulo]);
  revalidatePath("/pendientes");
}

export async function alternarPendiente(id: number, hecho: boolean) {
  await query("UPDATE pendientes SET hecho = $1 WHERE id = $2", [hecho, id]);
  revalidatePath("/pendientes");
}

export async function borrarPendiente(id: number) {
  await query("DELETE FROM pendientes WHERE id = $1", [id]);
  revalidatePath("/pendientes");
}
