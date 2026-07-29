import type { Metadata } from "next";
import Link from "next/link";
import RegistroForm from "@/components/auth/registro-form";

export const metadata: Metadata = { title: "Crear cuenta · Kipu" };

export default function RegistroPage() {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 50% at 50% 0%, var(--accent-soft), transparent 70%), radial-gradient(40% 40% at 80% 100%, var(--accent-soft), transparent 70%)",
        }}
      />
      <div className="anim-in relative w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-accent text-lg font-bold text-accent-fg shadow-lg">
            K
          </div>
          <h1 className="mt-3 text-xl font-semibold tracking-tight">Crea tu Kipu</h1>
          <p className="mt-1 text-sm text-muted">Tu centro de control personal</p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
          <RegistroForm />
        </div>

        <p className="mt-4 text-center text-sm text-muted">
          ¿Ya tienes cuenta?{" "}
          <Link href="/login" className="font-medium text-accent hover:underline">
            Inicia sesión
          </Link>
        </p>
      </div>
    </div>
  );
}
