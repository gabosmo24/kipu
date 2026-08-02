"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Bell, ChevronRight, LogOut, UserRound } from "lucide-react";
import { NAV_LINKS, NAV_GROUPS, type NavLink } from "@/lib/nav";
import { textoBadge } from "@/lib/alertas-ui";
import { logoutAction } from "@/app/perfil/actions";
import type { Usuario } from "@/lib/auth";
import { Contador, Chip } from "@/components/ui/chip";

type Badges = { pendientes: number; agendaHoy: number; alertas: number };

// Módulos de primer nivel que NO son finanzas (finanzas se despliega en grupos).
const SUELTOS = ["/", "/alertas", "/agenda", "/pendientes", "/proyectos", "/calendario"];

export default function Sidebar({ user, badges }: { user: Usuario; badges: Badges }) {
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [cerrados, setCerrados] = useState<Set<string>>(new Set());
  const [menuPerfil, setMenuPerfil] = useState(false);
  // En pantalla chica la barra vive como riel de íconos y se abre al tocar uno.
  // Arranca cerrada en servidor y cliente, así que no hay desajuste al hidratar;
  // lo demás lo resuelve CSS con `lg:`, que no depende de JS.
  const [abierta, setAbierta] = useState(false);

  // Se consulta en el manejador, no al renderizar: leer el ancho durante el
  // render sí traería desajuste de hidratación.
  const enPantallaChica = () =>
    typeof window !== "undefined" && !window.matchMedia("(min-width: 1024px)").matches;

  /** Primer toque abre la barra; con la barra abierta, el toque navega. */
  function alTocarItem(e: React.MouseEvent) {
    if (!enPantallaChica()) return;
    if (!abierta) {
      e.preventDefault();
      setAbierta(true);
    } else {
      setAbierta(false);
    }
  }

  // Lo que solo tiene sentido con la barra desplegada.
  const soloAncha = abierta ? "" : "hidden lg:block";
  const soloAnchaInline = abierta ? "" : "hidden lg:inline";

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
        onClick={alTocarItem}
        title={label}
        className={`fila-nav relative flex items-center gap-2.5 rounded-app py-1 text-nav transition-colors ${
          abierta ? "px-3" : "justify-center px-2 lg:justify-start lg:px-3"
        } ${
          on ? "bg-accent-soft font-medium text-accent" : "text-muted hover:bg-surface-2 hover:text-text"
        }`}
      >
        <Icon size={14} strokeWidth={2} className="shrink-0" />
        <span className={`flex-1 truncate ${soloAnchaInline}`}>{label}</span>
        {badge !== null &&
          (abierta ? (
            <Contador activo={on}>{href === "/alertas" ? textoBadge(badge) : badge}</Contador>
          ) : (
            <>
              {/* Colapsada no cabe el número: un punto avisa que hay algo. */}
              <span className="absolute right-1.5 top-1 h-1.5 w-1.5 rounded-full bg-accent lg:hidden" />
              <Contador activo={on} className="hidden lg:grid">
                {href === "/alertas" ? textoBadge(badge) : badge}
              </Contador>
            </>
          ))}
      </Link>
    );
  };

  return (
    <>
      {/* Con la barra desplegada sobre el contenido, un toque fuera la cierra. */}
      {abierta && (
        <button
          type="button"
          aria-label="Cerrar menú"
          onClick={() => setAbierta(false)}
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
        />
      )}

      {/* Espaciador: guarda el lugar de la barra en el flujo. La barra va fija,
          así que desplegarla no re-acomoda ni empuja el contenido. */}
      <div aria-hidden className="w-14 shrink-0 lg:w-56" />

      <aside
        className={`fixed left-0 top-0 z-50 scroll-estable flex h-screen flex-col overflow-y-auto border-r border-line bg-surface transition-[width] duration-200 ease-[var(--ease-out)] ${
          abierta ? "w-56 shadow-modal lg:shadow-none" : "w-14 lg:w-56"
        }`}
      >
        <div className={abierta ? "px-4 py-4" : "px-2 py-4 lg:px-4"}>
          <Link
            href="/"
            onClick={alTocarItem}
            className={`flex items-center gap-2 ${abierta ? "" : "justify-center lg:justify-start"}`}
          >
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-chip bg-accent font-bold text-accent-fg">
              K
            </span>
            <span className={`text-lg font-semibold tracking-tight ${soloAnchaInline}`}>Kipu</span>
          </Link>
        </div>

        <nav className={`flex flex-1 flex-col gap-3 pb-3 ${abierta ? "px-3" : "px-1.5 lg:px-3"}`}>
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
                  aria-expanded={abierto}
                  className={`w-full items-center gap-1 px-3 pb-1 text-micro font-semibold uppercase tracking-wide text-muted transition-colors hover:text-text ${
                    abierta ? "flex" : "hidden lg:flex"
                  }`}
                >
                  <ChevronRight size={12} className={`transition-transform ${abierto ? "rotate-90" : ""}`} />
                  {g.label}
                </button>
                {/* En el riel, una línea ocupa el lugar exacto del encabezado.
                    Sin ella los íconos subían al minimizar y la barra parecía
                    reacomodarse entera; con ella se quedan clavados donde
                    estaban y solo cambia el ancho. Mismo alto y mismo `pb` que
                    el botón de arriba, para que midan igual. */}
                {!abierta && (
                  <div aria-hidden className="flex h-5 items-center pb-1 lg:hidden">
                    <span className="h-px w-full bg-line" />
                  </div>
                )}
                {/* En el riel no se ve el encabezado del grupo, así que
                    tampoco hay cómo desplegarlo: ahí se muestran todos los
                    íconos aunque el grupo esté cerrado. Con la barra ancha
                    —desktop o desplegada— sí manda el colapso. */}
                <div
                  className={
                    abierto
                      ? "flex flex-col gap-0.5"
                      : abierta
                        ? "hidden"
                        : "flex flex-col gap-0.5 lg:hidden"
                  }
                >
                  {g.items.map((l) => (
                    <Item key={l.href} link={l} />
                  ))}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Perfil: al hacer clic se abren las opciones */}
        <div className={`relative border-t border-line ${abierta ? "p-3" : "p-1.5 lg:p-3"}`}>
        {menuPerfil && (
          <>
            {/* Capa para cerrar al hacer clic fuera */}
            <button
              type="button"
              aria-label="Cerrar menú"
              onClick={() => setMenuPerfil(false)}
              className="fixed inset-0 z-10 cursor-default"
            />
            {/* En el riel el menú no cabe dentro de 56 px, así que sale al
                lado con ancho propio. Va `fixed` y no `absolute` porque la
                barra recorta con `overflow-y`, y lo cortaría. Con la barra
                ancha vuelve a colgar de arriba del botón. */}
            <div
              className={`menu-arriba z-20 overflow-hidden rounded-app border border-line bg-surface p-1 shadow-flotante ${
                abierta
                  ? "absolute bottom-[calc(100%-0.5rem)] left-3 right-3"
                  : "fixed bottom-3 left-[3.75rem] w-52 lg:absolute lg:bottom-[calc(100%-0.5rem)] lg:left-3 lg:right-3 lg:w-auto"
              }`}
            >
              <Link
                href="/perfil"
                onClick={() => setMenuPerfil(false)}
                className="flex items-center gap-2.5 rounded-chip px-2.5 py-1.5 text-nav text-muted transition-colors hover:bg-surface-2 hover:text-text"
              >
                <UserRound size={14} /> Mi perfil
              </Link>
              <Link
                href="/perfil#notificaciones"
                onClick={() => setMenuPerfil(false)}
                className="flex items-center gap-2.5 rounded-chip px-2.5 py-1.5 text-nav text-muted transition-colors hover:bg-surface-2 hover:text-text"
              >
                <Bell size={14} /> Notificaciones
              </Link>
              <button
                type="button"
                onClick={() => startTransition(() => logoutAction())}
                disabled={pending}
                className="flex w-full items-center gap-2.5 rounded-chip px-2.5 py-1.5 text-nav text-muted transition-colors hover:bg-surface-2 hover:text-danger disabled:opacity-60"
              >
                <LogOut size={14} /> {pending ? "Saliendo…" : "Cerrar sesión"}
              </button>
            </div>
          </>
        )}
        <button
          type="button"
          // El perfil no navega a ningún lado: abre su menú, y eso vale igual
          // en el riel. Es el único ítem que no despliega la barra al tocarlo.
          onClick={() => setMenuPerfil((v) => !v)}
          aria-expanded={menuPerfil}
          className={`fila-nav flex w-full items-center gap-2.5 rounded-app py-1 text-left text-nav transition-colors ${
            abierta ? "px-3" : "justify-center px-2 lg:justify-start lg:px-3"
          } ${
            pathname.startsWith("/perfil") || menuPerfil
              ? "bg-accent-soft font-medium text-accent"
              : "text-muted hover:bg-surface-2 hover:text-text"
          }`}
        >
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold">
            {iniciales || <UserRound size={14} />}
          </span>
          <span className={`min-w-0 flex-1 ${soloAncha}`}>
            <span className="block truncate text-nav font-medium text-text">{user.nombre}</span>
            <span className="block truncate text-xs text-muted">@{user.usuario}</span>
          </span>
          {/* Envuelto y no con la clase encima del chip: `Chip` ya trae
              `inline-flex`, y en Tailwind esa utilidad le gana a `hidden`. El
              chip se quedaba visible en el riel y empujaba al avatar fuera. */}
          <span className={soloAnchaInline}>
            <Chip tono="accent" className="px-1 py-0 uppercase">
              {user.plan}
            </Chip>
          </span>
        </button>
        </div>
      </aside>
    </>
  );
}
