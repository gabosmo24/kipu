"use server";

import { redirect } from "next/navigation";
import { findByUsuario, verifyPassword } from "@/lib/auth";
import { setSession } from "@/lib/session";

export type LoginState = { error: string | null };

export async function loginAction(_prev: LoginState, fd: FormData): Promise<LoginState> {
  const usuario = String(fd.get("usuario") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  if (!usuario || !password) return { error: "Escribe usuario y contraseña" };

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

  await setSession(user.id);
  redirect("/");
}
