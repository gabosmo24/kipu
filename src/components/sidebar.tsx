"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Bell, ChevronRight, LogOut, UserRound } from "lucide-react";
import { NAV_LINKS, NAV_GROUPS, type NavLink } from "@/lib/nav";
import { textoBadge } from "@/lib/alertas-ui";
import { logoutAction } from "@/app/perfil/actions";
import type { Usuario } from "@/lib/auth";

type Badges = { pendientes: number; agendaHoy: number; alertas: number };

// Módulos de primer nivel que NO son finanzas (finanzas se despliega en grupos).
const SUELTOS = ["/", "/alertas", "/agenda", "/pendientes", "/proyectos", "/calendario"];

export default function Sidebar({ user, badges }: { user: Usuario; badges: Badges }) {
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [cerrados, setCerrados] = useState<Set<string>>(new Set());
  const [menuPerfil, setMenuPerfil] = useState(false);

  // Estado de los grupos colapsados (persistido, como en hermes).
  useEffect(() => {
    try {
      const raw = localStorage.getItem("kipu.sidebar.grupos");
      // Hidratación desde localStorage al montar: caso legítimo de setState en efecto.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setCerrados(new Set(JSON.parse(raw) as string[]));
    } catch {
      /* noop */
    }
  }, []);

  function toggleGrupo(id: string) {
    setCerrados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem("kipu.sidebar.grupos", JSON.stringify([...next]));
      } catch {
        /* noop */
      }
      return next;
    });
  }

  const iniciales = user.nombre
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const activos = new Set(user.modulos);
  const sueltos = NAV_LINKS.filter(
    (l) =>
      SUELTOS.includes(l.href) &&
      (l.href === "/" ||
        l.href === "/alertas" ||
        activos.has((l.href === "/proyectos" ? "/pendientes" : l.href).replace(/^\//, "")))
  );
  const conFinanzas = activos.has("finanzas");

  const badgeDe = (href: string): number | null => {
    if (href === "/alertas" && badges.alertas > 0) return badges.alertas;
    if (href === "/pendientes" && badges.pendientes > 0) return badges.pendientes;
    if (href === "/agenda" && badges.agendaHoy > 0) return badges.agendaHoy;
    return null;
  };

  const esActivo = (href: string) =>
    href === "/" ? pathname === "/" : href === "/finanzas" ? pathname === "/finanzas" : pathname === href;

  // Mismo tamaño de texto e ícono en todos los niveles (consistencia visual).
  const Item = ({ link }: { link: NavLink }) => {
    const { href, label, icon: Icon } = link;
    const on = esActivo(href);
    const badge = badgeDe(href);
    return (
      <Link
        href={href}
        className={`flex items-center gap-2.5 rounded-app px-3 py-1.5 text-[13px] transition-colors ${
          on ? "bg-accent-soft font-medium text-accent" : "text-muted hover:bg-surface-2 hover:text-text"
        }`}
      >
        <Icon size={15} strokeWidth={2} />
        <span className="flex-1 truncate">{label}</span>
        {badge !== null && (
          <span
            className={`grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10px] font-semibold ${
              on ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted"
            }`}
          >
            {href === "/alertas" ? textoBadge(badge) : badge}
          </span>
        )}
      </Link>
    );
  };

  return (
    <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col self-start overflow-y-auto border-r border-line bg-surface">
      <div className="px-5 py-5">
        <Link href="/" className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-accent font-bold text-accent-fg">K</span>
          <span className="text-lg font-semibold tracking-tight">Kipu</span>
        </Link>
      </div>

      <nav className="flex flex-1 flex-col gap-3 px-3 pb-3">
        {/* Dashboard + módulos sueltos */}
        <div className="flex flex-col gap-0.5">
          {sueltos.map((l) => (
            <Item key={l.href} link={l} />
          ))}
        </div>

        {/* Grupos de finanzas */}
        {conFinanzas &&
          NAV_GROUPS.map((g) => {
            const abierto = !cerrados.has(g.id);
            return (
              <div key={g.id}>
                <button
                  type="button"
                  onClick={() => toggleGrupo(g.id)}
                  className="flex w-full items-center gap-1 px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted transition-colors hover:text-text"
                >
                  <ChevronRight size={12} className={`transition-transform ${abierto ? "rotate-90" : ""}`} />
                  {g.label}
                </button>
                {abierto && (
                  <div className="flex flex-col gap-0.5">
                    {g.items.map((l) => (
                      <Item key={l.href} link={l} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
      </nav>

      {/* Perfil: al hacer clic se abren las opciones */}
      <div className="relative border-t border-line p-3">
        {menuPerfil && (
          <>
            {/* Capa para cerrar al hacer clic fuera */}
            <button
              type="button"
              aria-label="Cerrar menú"
              onClick={() => setMenuPerfil(false)}
              className="fixed inset-0 z-10 cursor-default"
            />
            <div className="anim-in absolute bottom-[calc(100%-0.5rem)] left-3 right-3 z-20 overflow-hidden rounded-app border border-line bg-surface p-1 shadow-lg">
              <Link
                href="/perfil"
                onClick={() => setMenuPerfil(false)}
                className="flex items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-text"
              >
                <UserRound size={15} /> Mi perfil
              </Link>
              <Link
                href="/perfil#notificaciones"
                onClick={() => setMenuPerfil(false)}
                className="flex items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-text"
              >
                <Bell size={15} /> Notificaciones
              </Link>
              <button
                type="button"
                onClick={() => startTransition(() => logoutAction())}
                disabled={pending}
                className="flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-danger disabled:opacity-60"
              >
                <LogOut size={15} /> {pending ? "Saliendo…" : "Cerrar sesión"}
              </button>
            </div>
          </>
        )}
        <button
          type="button"
          onClick={() => setMenuPerfil((v) => !v)}
          aria-expanded={menuPerfil}
          className={`flex w-full items-center gap-3 rounded-app px-3 py-2 text-left text-sm transition-colors ${
            pathname.startsWith("/perfil") || menuPerfil
              ? "bg-accent-soft font-medium text-accent"
              : "text-muted hover:bg-surface-2 hover:text-text"
          }`}
        >
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold">
            {iniciales || <UserRound size={14} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-text">{user.nombre}</span>
            <span className="block truncate text-xs text-muted">@{user.usuario}</span>
          </span>
          <span className="rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium uppercase text-accent">
            {user.plan}
          </span>
        </button>
      </div>
    </aside>
  );
}
