"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { getCurrentUserId } from "@/lib/session";

const PLANES = ["free", "pro", "elite"];

// Cambia el plan del usuario. Por ahora sin cobro real (se integrará una pasarela
// de pago después); deja el plan listo para gatear funciones premium.
export async function cambiarPlanAction(fd: FormData) {
  const plan = String(fd.get("plan") ?? "").trim();
  if (!PLANES.includes(plan)) return;
  const uid = await getCurrentUserId();
  if (!uid) return;
  await query(`UPDATE usuarios SET plan = $1 WHERE id = $2`, [plan, uid]);
  revalidatePath("/planes");
  revalidatePath("/", "layout");
  revalidatePath("/perfil");
}
