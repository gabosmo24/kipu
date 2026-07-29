import { cookies } from "next/headers";
import crypto from "node:crypto";

// Sesión en cookie firmada (HMAC-SHA256). No guarda estado en servidor.
const COOKIE = "kipu_sesion";

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "SESSION_SECRET no configurado (o muy corto). Requerido en producción."
      );
    }
    return "dev-inseguro-solo-para-desarrollo-local-cambiar";
  }
  return s;
}

function sign(uid: string): string {
  return crypto.createHmac("sha256", secret()).update(uid).digest("hex");
}

function makeToken(uid: string): string {
  return `${uid}.${sign(uid)}`;
}

/** Lee y verifica la cookie de sesión. Devuelve el id de usuario o null. */
export async function getCurrentUserId(): Promise<string | null> {
  const tok = (await cookies()).get(COOKIE)?.value;
  if (!tok) return null;
  const i = tok.lastIndexOf(".");
  if (i < 0) return null;
  const uid = tok.slice(0, i);
  const sig = tok.slice(i + 1);
  const expected = sign(uid);
  if (sig.length !== expected.length) return null;
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  } catch {
    return null;
  }
  return uid;
}

export async function setSession(uid: string): Promise<void> {
  (await cookies()).set(COOKIE, makeToken(uid), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
