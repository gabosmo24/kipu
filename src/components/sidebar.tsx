"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { LogOut, UserRound } from "lucide-react";
import { NAV_LINKS } from "@/lib/nav";
import { logoutAction } from "@/app/perfil/actions";
import type { Usuario } from "@/lib/auth";

export default function Sidebar({ user }: { user: Usuario }) {
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  const iniciales = user.nombre
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  // Dashboard siempre; los demás según los módulos activos del usuario.
  const activos = new Set(user.modulos);
  const links = NAV_LINKS.filter(
    (l) => l.href === "/" || activos.has(l.href.replace(/^\//, ""))
  );

  return (
    <aside className="sticky top-0 flex h-screen w-56 shrink-0 flex-col self-start overflow-y-auto border-r border-line bg-surface">
      <div className="px-5 py-5">
        <Link href="/" className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-accent font-bold text-accent-fg">
            K
          </span>
          <span className="text-lg font-semibold tracking-tight">Kipu</span>
        </Link>
      </div>

      <nav className="flex flex-1 flex-col gap-0.5 px-3">
        {links.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-app px-3 py-2 text-sm transition-colors ${
                active
                  ? "bg-accent-soft font-medium text-accent"
                  : "text-muted hover:bg-surface-2 hover:text-text"
              }`}
            >
              <Icon size={18} strokeWidth={2} />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* Perfil + cerrar sesión */}
      <div className="border-t border-line p-3">
        <Link
          href="/perfil"
          className={`flex items-center gap-3 rounded-app px-3 py-2 text-sm transition-colors ${
            pathname.startsWith("/perfil")
              ? "bg-accent-soft font-medium text-accent"
              : "text-muted hover:bg-surface-2 hover:text-text"
          }`}
        >
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold">
            {iniciales || <UserRound size={14} />}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-text">{user.nombre}</span>
            <span className="block truncate text-xs text-muted">@{user.usuario}</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => startTransition(() => logoutAction())}
          disabled={pending}
          className="mt-1 flex w-full items-center gap-3 rounded-app px-3 py-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-danger disabled:opacity-60"
        >
          <LogOut size={18} />
          {pending ? "Saliendo…" : "Cerrar sesión"}
        </button>
      </div>
    </aside>
  );
}
