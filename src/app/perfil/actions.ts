"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { getCurrentUser, verifyPassword, hashPassword } from "@/lib/auth";
import { getCurrentUserId, clearSession } from "@/lib/session";

export async function logoutAction() {
  await clearSession();
  redirect("/login");
}

export type PasswordState = { ok: boolean; error: string | null };

export async function cambiarPasswordAction(
  _prev: PasswordState,
  fd: FormData
): Promise<PasswordState> {
  const actual = String(fd.get("actual") ?? "");
  const nueva = String(fd.get("nueva") ?? "");
  const confirmar = String(fd.get("confirmar") ?? "");

  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesión no válida" };
  if (!actual || !nueva) return { ok: false, error: "Completa todos los campos" };
  if (nueva.length < 5) return { ok: false, error: "La nueva contraseña debe tener al menos 5 caracteres" };
  if (nueva !== confirmar) return { ok: false, error: "La confirmación no coincide" };

  const uid = await getCurrentUserId();
  const rows = await query<{ pass_hash: string }>(
    `SELECT pass_hash FROM usuarios WHERE id = $1`,
    [uid]
  );
  const stored = rows[0]?.pass_hash;
  if (!stored || !verifyPassword(actual, stored)) {
    return { ok: false, error: "La contraseña actual es incorrecta" };
  }

  await query(`UPDATE usuarios SET pass_hash = $1 WHERE id = $2`, [hashPassword(nueva), uid]);
  revalidatePath("/perfil");
  return { ok: true, error: null };
}
