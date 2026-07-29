"use server";

import { redirect } from "next/navigation";
import { query } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { setSession } from "@/lib/session";

export type RegistroState = { error: string | null };

export async function registroAction(
  _prev: RegistroState,
  fd: FormData
): Promise<RegistroState> {
  const nombre = String(fd.get("nombre") ?? "").trim();
  const usuario = String(fd.get("usuario") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const confirmar = String(fd.get("confirmar") ?? "");

  if (!nombre) return { error: "Escribe tu nombre" };
  if (!/^[a-z0-9._-]{3,20}$/.test(usuario))
    return { error: "Usuario: 3–20 caracteres (letras, números, . _ -)" };
  if (password.length < 5) return { error: "La contraseña debe tener al menos 5 caracteres" };
  if (password !== confirmar) return { error: "Las contraseñas no coinciden" };

  let id: string;
  try {
    const rows = await query<{ id: string }>(
      `INSERT INTO usuarios (nombre, usuario, pass_hash) VALUES ($1,$2,$3) RETURNING id`,
      [nombre, usuario, hashPassword(password)]
    );
    id = rows[0].id;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (/unique|duplicate/i.test(msg)) return { error: "Ese usuario ya está ocupado" };
    return { error: "No se pudo crear la cuenta" };
  }

  await setSession(id);
  redirect("/");
}
