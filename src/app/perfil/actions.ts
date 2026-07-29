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

export type PrefState = { ok: boolean; error: string | null };

const MODULOS_VALIDOS = ["finanzas", "agenda", "pendientes", "calendario"];

export async function guardarPreferenciasAction(
  _prev: PrefState,
  fd: FormData
): Promise<PrefState> {
  const nombre = String(fd.get("nombre") ?? "").trim();
  const moneda_base = String(fd.get("moneda_base") ?? "MXN").trim().toUpperCase().slice(0, 3);
  const modulos = fd
    .getAll("modulos")
    .map(String)
    .filter((m) => MODULOS_VALIDOS.includes(m));
  if (!nombre) return { ok: false, error: "El nombre es requerido" };

  const uid = await getCurrentUserId();
  if (!uid) return { ok: false, error: "Sesión no válida" };
  await query(
    `UPDATE usuarios SET nombre = $1, moneda_base = $2, modulos = $3::jsonb WHERE id = $4`,
    [nombre, moneda_base, JSON.stringify(modulos), uid]
  );
  revalidatePath("/perfil");
  revalidatePath("/", "layout"); // refresca el sidebar (nombre + módulos)
  return { ok: true, error: null };
}

const NOTIF_VALIDAS = ["pagos", "pendientes", "resumen", "cobros"];

/** Qué avisos quiere ver el usuario en el dashboard y (a futuro) por correo. */
export async function guardarNotificacionesAction(
  _prev: PrefState,
  fd: FormData
): Promise<PrefState> {
  const notif = fd
    .getAll("notificaciones")
    .map(String)
    .filter((n) => NOTIF_VALIDAS.includes(n));
  const uid = await getCurrentUserId();
  if (!uid) return { ok: false, error: "Sesión no válida" };
  await query(`UPDATE usuarios SET notificaciones = $1::jsonb WHERE id = $2`, [
    JSON.stringify(notif),
    uid,
  ]);
  revalidatePath("/perfil");
  return { ok: true, error: null };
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
