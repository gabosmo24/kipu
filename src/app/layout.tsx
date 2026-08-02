import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import Sidebar from "@/components/sidebar";
import { ConfirmProvider } from "@/components/ui/confirm";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { CATEGORIAS, todayMx } from "@/lib/finanzas/dominio";
import { getCategorias } from "@/lib/finanzas/categorias";
import { CategoriasProvider } from "@/components/finanzas/categorias-context";
import { getProyectos } from "@/lib/tareas";
import {
  ProyectosProvider,
  type ProyectoOpcion,
} from "@/components/agenda/proyectos-context";
import Avisos from "@/components/alertas/avisos";
import SinArrastreDeEnlaces from "@/components/ui/sin-arrastre-de-enlaces";
import TemaProvider from "@/components/tema-provider";
import { Toaster } from "@/components/ui/toast";
import { contarNoLeidas, generarAlertas } from "@/lib/alertas";

const sans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Kipu",
  description: "Control de finanzas, agenda, pendientes y calendario",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();

  // Micro-información contextual para la barra lateral (consultas ligeras).
  let badges = { pendientes: 0, agendaHoy: 0, alertas: 0 };
  let categorias = CATEGORIAS;
  let proyectos: ProyectoOpcion[] = [];
  if (user) {
    categorias = await getCategorias();
    try {
      proyectos = (await getProyectos()).map((p) => ({
        id: p.id,
        nombre: p.nombre,
        color: p.color,
      }));
    } catch {
      // sin proyectos → el selector queda vacío
    }
    try {
      // Se registran las alertas que toquen antes de contarlas, para que el
      // número de la barra lateral no vaya un paso atrás. Va throttleado por
      // dentro: no se rehace en cada navegación.
      await generarAlertas(user.id);
      const [t, a, al] = await Promise.all([
        query<{ n: number }>(
          "SELECT count(*)::int n FROM tareas WHERE estado = 'abierta' AND tarea_padre_id IS NULL"
        ),
        query<{ n: number }>("SELECT count(*)::int n FROM agenda_eventos WHERE fecha = $1", [
          todayMx(),
        ]),
        contarNoLeidas(),
      ]);
      badges = { pendientes: t[0]?.n ?? 0, agendaHoy: a[0]?.n ?? 0, alertas: al };
    } catch {
      // sin datos → sin badges
    }
  }

  return (
    // `suppressHydrationWarning` porque el tema se escribe en el `<html>` antes
    // de que React hidrate: el servidor no puede saber qué eligió este
    // navegador, y sin esto React avisaría de una diferencia que es a propósito.
    <html lang="es" suppressHydrationWarning className={`${sans.variable} ${mono.variable}`}>
      <body className="font-sans">
        <TemaProvider>
        {/* Fuera del `if` de sesión, igual que el de arrastre: entrar y
            registrarse también avisan cuando algo sale mal. */}
        <Toaster>
        <SinArrastreDeEnlaces />
        {user ? (
          <ConfirmProvider>
            <CategoriasProvider categorias={categorias}>
              <ProyectosProvider proyectos={proyectos}>
              <div className="flex min-h-screen">
                {/* Antes de la barra hay ~20 enlaces que había que tabular en
                    CADA pantalla para llegar al contenido. Este salto los brinca
                    y solo aparece al enfocarlo con el teclado. */}
                <a
                  href="#contenido"
                  className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-app focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-accent-fg"
                >
                  Saltar al contenido
                </a>
                <Sidebar user={user} badges={badges} />
                <main id="contenido" className="flex-1 min-w-0 px-6 py-8 md:px-10 md:py-10">
                  {children}
                </main>
                {/* Los avisos de todo tipo suenan en cualquier pantalla. */}
                <Avisos />
              </div>
              </ProyectosProvider>
            </CategoriasProvider>
          </ConfirmProvider>
        ) : (
          children
        )}
        </Toaster>
        </TemaProvider>
      </body>
    </html>
  );
}
