import { NextResponse, type NextRequest } from "next/server";

// Verifica la firma HMAC de la cookie de sesión (Web Crypto, compatible con edge).
// Debe coincidir con la lógica de src/lib/session.ts.
function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) return "dev-inseguro-solo-para-desarrollo-local-cambiar";
  return s;
}

async function firmaValida(token: string): Promise<boolean> {
  const i = token.lastIndexOf(".");
  if (i < 1) return false;
  const uid = token.slice(0, i);
  const sig = token.slice(i + 1);
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(uid));
  const esperado = Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return sig.length === esperado.length && sig === esperado;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // El cron entra sin cookie: se autentica con su propio secreto dentro del
  // endpoint. Si pasara por aquí, terminaría redirigido a /login.
  if (pathname.startsWith("/api/cron/")) return NextResponse.next();

  // El service worker lo pide el navegador por su cuenta y tiene que poder
  // bajarlo siempre; redirigido a /login no se registra nunca.
  if (pathname === "/sw.js") return NextResponse.next();

  const publica = pathname === "/login" || pathname === "/registro";
  const token = req.cookies.get("kipu_sesion")?.value;
  const conSesion = token ? await firmaValida(token) : false;

  if (!conSesion && !publica) {
    const res = NextResponse.redirect(new URL("/login", req.url));
    if (token) res.cookies.delete("kipu_sesion"); // limpia cookie inválida
    return res;
  }
  if (conSesion && publica) {
    return NextResponse.redirect(new URL("/", req.url));
  }
  return NextResponse.next();
}

export const config = {
  /**
   * Los archivos estáticos quedan fuera. Las imágenes importan de más: el
   * optimizador de Next se pide a sí mismo el original, y si esa petición
   * termina redirigida a /login, la optimización falla con 400 —el fondo del
   * login simplemente no aparece—. `.png` y `.svg` ya estaban; faltaban los
   * demás formatos.
   */
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.png|.*\\.svg|.*\\.webp|.*\\.avif|.*\\.jpe?g|.*\\.gif|.*\\.ico).*)",
  ],
};
