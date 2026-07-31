import type { Metadata } from "next";
import { existsSync } from "node:fs";
import path from "node:path";
import Image from "next/image";
import Link from "next/link";
import LoginForm from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Entrar · Kipu" };

const FONDO = "/images/login.webp";

export default function LoginPage() {
  // Mientras no haya imagen se queda el resplandor de siempre, en vez de una
  // pantalla con un hueco roto.
  const hayFondo = existsSync(path.join(process.cwd(), "public", FONDO));

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4">
      {hayFondo ? (
        <>
          {/* `fill` + `object-cover`: cubre toda la pantalla sin deformarse,
              recortando lo que sobre. `priority` porque es lo primero que se
              ve; sin él entra tarde y la pantalla parpadea. */}
          <Image src={FONDO} alt="" fill priority sizes="100vw" className="object-cover" />
          {/* Nada de velo oscuro: la ilustración es clara y se apagaría. Solo
              un resplandor blanco al centro, para que la tarjeta caiga siempre
              sobre fondo limpio aunque el recorte mueva los dibujos —en un
              teléfono se recortan los lados—. */}
          <div
            aria-hidden
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(50% 42% at 50% 50%, rgba(255,255,255,.92) 0%, rgba(255,255,255,.55) 55%, rgba(255,255,255,0) 78%)",
            }}
          />
        </>
      ) : (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(60% 50% at 50% 0%, var(--accent-soft), transparent 70%), radial-gradient(40% 40% at 80% 100%, var(--accent-soft), transparent 70%)",
          }}
        />
      )}

      <div className="anim-in relative w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-accent text-lg font-bold text-accent-fg shadow-lg">
            K
          </div>
          {/* Sobre la ilustración el texto va oscuro pase lo que pase: el fondo
              es claro siempre, así que en tema oscuro `text-text` (casi blanco)
              quedaría ilegible encima. */}
          <h1
            className={`mt-3 text-xl font-semibold tracking-tight ${
              hayFondo ? "text-slate-900" : ""
            }`}
          >
            Kipu
          </h1>
          <p className={`mt-1 text-sm ${hayFondo ? "text-slate-600" : "text-muted"}`}>
            Tu centro de control personal
          </p>
        </div>

        <div
          className={`rounded-2xl border border-line bg-surface p-6 ${
            hayFondo ? "shadow-2xl" : "shadow-sm"
          }`}
        >
          <LoginForm />
        </div>

        <p className={`mt-4 text-center text-sm ${hayFondo ? "text-slate-600" : "text-muted"}`}>
          ¿No tienes cuenta?{" "}
          <Link
            href="/registro"
            className={`font-medium hover:underline ${hayFondo ? "text-indigo-700" : "text-accent"}`}
          >
            Regístrate
          </Link>
        </p>
      </div>
    </div>
  );
}
