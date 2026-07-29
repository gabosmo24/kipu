"use server";

import { redirect } from "next/navigation";
import { findByUsuario, verifyPassword } from "@/lib/auth";
import { setSession } from "@/lib/session";
import { demasiadosIntentos, limpiarIntentos } from "@/lib/rate-limit";

export type LoginState = { error: string | null };

const MAX_INTENTOS = 8;
const VENTANA_MS = 10 * 60 * 1000; // 10 minutos

export async function loginAction(_prev: LoginState, fd: FormData): Promise<LoginState> {
  const usuario = String(fd.get("usuario") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  if (!usuario || !password) return { error: "Escribe usuario y contraseña" };

  // Rate limit por usuario (anti fuerza bruta).
  const key = `login:${usuario.toLowerCase()}`;
  if (demasiadosIntentos(key, MAX_INTENTOS, VENTANA_MS)) {
    return { error: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." };
  }

  const user = await findByUsuario(usuario);
  // Verificación de tiempo constante: si el usuario no existe, igual corremos un
  // hash "dummy" para no revelar por timing qué usuarios existen.
  const DUMMY_HASH =
    "0000000000000000000000000000000000000000000000000000000000000000:" +
    "0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000";
  const ok = user
    ? verifyPassword(password, user.pass_hash)
    : (verifyPassword(password, DUMMY_HASH), false);
  // Mismo mensaje para usuario/clave incorrectos (no revela cuál falló).
  if (!user || !ok) {
    return { error: "Usuario o contraseña incorrectos" };
  }

  limpiarIntentos(key); // login exitoso: reinicia el contador
  await setSession(user.id);
  redirect("/");
}
