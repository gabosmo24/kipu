import { NextResponse, type NextRequest } from "next/server";

// Redirección de acceso: sin cookie de sesión → /login. La verificación real de
// la firma y el aislamiento de datos ocurren en el servidor (getCurrentUser + RLS).
export function middleware(req: NextRequest) {
  const tieneCookie = req.cookies.has("kipu_sesion");
  const { pathname } = req.nextUrl;
  const enLogin = pathname === "/login";

  if (!tieneCookie && !enLogin) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  if (tieneCookie && enLogin) {
    return NextResponse.redirect(new URL("/", req.url));
  }
  return NextResponse.next();
}

export const config = {
  // Todo excepto assets estáticos y el manifiesto.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.png|.*\\.svg).*)"],
};
