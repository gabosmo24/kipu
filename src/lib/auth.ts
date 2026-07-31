import crypto from "node:crypto";
import { query } from "@/lib/db";
import { getCurrentUserId } from "@/lib/session";

export type Usuario = {
  id: string;
  nombre: string;
  usuario: string;
  moneda_base: string;
  modulos: string[];
  plan: string;
  notificaciones: string[];
};

// Hash de contraseña con scrypt nativo (formato "salt:hash" en hex).
export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const h = crypto.scryptSync(pw, salt, 64).toString("hex");
  return `${salt}:${h}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [salt, h] = stored.split(":");
  if (!salt || !h) return false;
  const test = crypto.scryptSync(pw, salt, 64).toString("hex");
  const a = Buffer.from(h, "hex");
  const b = Buffer.from(test, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Usuario autenticado actual (o null). */
export async function getCurrentUser(): Promise<Usuario | null> {
  const uid = await getCurrentUserId();
  if (!uid) return null;
  const rows = await query<Usuario>(
    `SELECT id, nombre, usuario, moneda_base, modulos, plan, notificaciones FROM usuarios WHERE id = $1`,
    [uid]
  );
  return rows[0] ?? null;
}

/** Busca un usuario por su nombre de usuario (para login). */
export async function findByUsuario(
  usuario: string
): Promise<(Usuario & { pass_hash: string }) | null> {
  const rows = await query<Usuario & { pass_hash: string }>(
    // Sin distinguir mayúsculas: "Gabo" y "gabo" son la misma persona, y en el
    // teléfono la primera letra sale en mayúscula sola. El registro ya guarda
    // en minúsculas; `lower()` de los dos lados cubre también lo que se haya
    // creado antes de esa regla, y el índice único sobre `lower(usuario)`
    // impide que existan dos que solo difieran en mayúsculas.
    `SELECT id, nombre, usuario, pass_hash FROM usuarios WHERE lower(usuario) = lower($1)`,
    [usuario]
  );
  return rows[0] ?? null;
}
