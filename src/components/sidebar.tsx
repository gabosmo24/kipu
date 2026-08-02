"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Bell, LogOut, UserRound } from "lucide-react";
import { NAV_LINKS, NAV_GROUPS, type NavLink } from "@/lib/nav";
import { textoBadge } from "@/lib/alertas-ui";
import { logoutAction } from "@/app/perfil/actions";
import type { Usuario } from "@/lib/auth";
import { Contador, Chip } from "@/components/ui/chip";
import SelectorTema from "@/components/ui/selector-tema";

type Badges = { pendientes: number; agendaHoy: number; alertas: number };

// Módulos de primer nivel que NO son finanzas (finanzas se despliega en grupos).
const SUELTOS = ["/", "/alertas", "/agenda", "/pendientes", "/proyectos", "/calendario"];

/**
 * Un renglón de la barra. Mismo tamaño de texto e ícono en todos los niveles.
 *
 * Va aquí afuera y no dentro de `Sidebar` a propósito: declarado adentro, cada
 * render lo vuelve un tipo de componente distinto y React **remonta los veinte
 * enlaces** al abrir o cerrar. Aparte del trabajo de más, un elemento recién
 * insertado no tiene estado anterior del cual animar, así que el rótulo
 * aparecía de golpe por más transición que tuviera.
 */
function Item({
  link,
  on,
  badge,
  abierta,
  velo,
  alTocar,
}: {
  link: NavLink;
  on: boolean;
  badge: number | null;
  abierta: boolean;
  velo: string;
  alTocar: (e: React.MouseEvent) => void;
}) {
  const { href, label, icon: Icon } = link;
  return (
    <Link
      href={href}
      onClick={alTocar}
      title={label}
      className={`fila-nav relative flex items-center rounded-app py-1 text-nav transition-colors ${
        abierta ? "ancha" : ""
      } ${on ? "bg-accent-soft font-medium text-accent" : "text-muted hover:bg-surface-2 hover:text-text"}`}
    >
      {/* Sin padding propio ni `justify-center`: la ranura ya ocupa el riel
          entero, así que el ícono queda en su centro en los dos anchos. */}
      <span className="ranura-barra">
        <Icon size={14} strokeWidth={2} />
      </span>
      <span className={`flex-1 truncate ${velo}`}>{label}</span>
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
}

export default function Sidebar({ user, badges }: { user: Usuario; badges: Badges }) {
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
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

  // Lo que solo tiene sentido con la barra desplegada. No se prende y apaga
  // con `hidden`: se abre y se cierra (ver `.velo-barra` en globals.css), que
  // es lo que hace que abrir y cerrar se sienta de una pieza.
  const velo = `velo-barra ${abierta ? "ancha" : ""}`;

  // Con la barra desplegada sobre el contenido, Escape la cierra: es la salida
  // que uno espera de cualquier cosa que se abre encima.
  useEffect(() => {
    if (!abierta) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierta(false);
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierta]);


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

  const item = (link: NavLink) => (
    <Item
      key={link.href}
      link={link}
      on={esActivo(link.href)}
      badge={badgeDe(link.href)}
      abierta={abierta}
      velo={velo}
      alTocar={alTocarItem}
    />
  );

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
        className={`scroll-barra-lateral fixed left-0 top-0 z-50 flex h-screen flex-col overflow-y-auto border-r border-line bg-surface transition-[width] duration-200 ease-[var(--ease-in-out)] ${
          abierta ? "w-56 shadow-modal lg:shadow-none" : "w-14 lg:w-56"
        }`}
      >
        {/* El mismo padding que el nav, para que el logo caiga en la misma
            columna que los íconos y no haya dos ejes en la barra. */}
        <div className="px-1.5 py-4">
          <Link href="/" onClick={alTocarItem} className="flex items-center">
            <span className="ranura-barra">
              <span className="grid h-7 w-7 place-items-center rounded-chip bg-accent font-bold text-accent-fg">
                K
              </span>
            </span>
            <span className={`whitespace-nowrap text-lg font-semibold tracking-tight ${velo}`}>
              Kipu
            </span>
          </Link>
        </div>

        <nav className="flex flex-1 flex-col gap-3 px-1.5 pb-3">
        {/* Dashboard + módulos sueltos */}
        <div className="flex flex-col gap-0.5">
          {sueltos.map((l) => item(l))}
        </div>

        {/* Grupos de finanzas. Los títulos ya no se colapsan: eran tres
            clics para esconder lo que igual se ve de un vistazo, y en el riel
            no había forma de volver a abrirlos. */}
        {conFinanzas &&
          NAV_GROUPS.map((g) => (
            <div key={g.id}>
              {/* Un solo encabezado para los dos anchos, y de ahí sale la
                  animación: en el riel el rótulo mide cero y la línea ocupa
                  todo; al desplegarse la línea primero se estira con la barra y
                  después cede sitio por la izquierda mientras entran las
                  letras. Ver `.grupo-*` en globals.css. */}
              <div className={`grupo-cabecera ${abierta ? "ancha" : ""}`}>
                <span className="grupo-rotulo">{g.label}</span>
                <span aria-hidden className="grupo-linea" />
              </div>
              <div className="flex flex-col gap-0.5">
                {g.items.map((l) => item(l))}
              </div>
            </div>
          ))}
        </nav>

        {/* Perfil: al hacer clic se abren las opciones */}
        <div className="relative border-t border-line px-1.5 py-3">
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
                  ? "absolute bottom-[calc(100%-0.5rem)] left-1.5 right-1.5"
                  : "fixed bottom-3 left-[3.75rem] w-52 lg:absolute lg:bottom-[calc(100%-0.5rem)] lg:left-1.5 lg:right-1.5 lg:w-auto"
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
              {/* Al final y separado por la línea: no es un destino como los
                  de arriba —no lleva a ninguna pantalla— sino un ajuste que se
                  cambia aquí mismo. Tocarlo no cierra el menú, a propósito:
                  así se ven los tres temas sin tener que volver a abrirlo. */}
              <SelectorTema />
            </div>
          </>
        )}
        <button
          type="button"
          // El perfil no navega a ningún lado: abre su menú, y eso vale igual
          // en el riel. Es el único ítem que no despliega la barra al tocarlo.
          onClick={() => setMenuPerfil((v) => !v)}
          aria-expanded={menuPerfil}
          className={`fila-nav fila-perfil flex w-full items-center rounded-app py-1 text-left text-nav transition-colors ${
            abierta ? "ancha" : ""
          } ${
            pathname.startsWith("/perfil") || menuPerfil
              ? "bg-accent-soft font-medium text-accent"
              : "text-muted hover:bg-surface-2 hover:text-text"
          }`}
        >
          {/* En la misma ranura que los íconos y el logo: el avatar es más
              grande, pero comparte el centro con ellos. */}
          <span className="ranura-barra">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-surface-2 text-micro font-semibold">
              {iniciales || <UserRound size={13} />}
            </span>
          </span>
          <span className={`min-w-0 flex-1 ${velo}`}>
            <span className="block truncate text-nav font-medium text-text">{user.nombre}</span>
            <span className="block truncate text-xs text-muted">@{user.usuario}</span>
          </span>
          {/* Envuelto y no con la clase encima del chip: `Chip` ya trae
              `inline-flex`, y en Tailwind esa utilidad le gana a `hidden`. El
              chip se quedaba visible en el riel y empujaba al avatar fuera. */}
          <span className={velo}>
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
