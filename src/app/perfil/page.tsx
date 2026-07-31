import Link from "next/link";
import { redirect } from "next/navigation";
import { UserRound, LogOut, Sliders, ShieldCheck, Bell } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { logoutAction } from "./actions";
import CambiarPasswordForm from "@/components/auth/cambiar-password-form";
import PreferenciasForm from "@/components/auth/preferencias-form";
import NotificacionesForm from "@/components/auth/notificaciones-form";
import SuscripcionPush from "@/components/alertas/suscripcion-push";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function PerfilPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // Si este usuario ya tiene una suscripción de push guardada y activa.
  const [push] = await query<{ n: number }>(
    `SELECT count(*)::int n FROM usuario_canales WHERE canal = 'push' AND activo`
  );
  const suscritoAPush = (push?.n ?? 0) > 0;

  const iniciales = user.nombre
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="w-full">
      <header className="mb-6 anim-in">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <UserRound size={24} className="text-accent" /> Perfil
        </h1>
        <p className="mt-1 text-sm text-muted">Tu cuenta y seguridad.</p>
      </header>

      <div className="mb-6 flex items-center gap-4 rounded-panel border border-line bg-surface p-5 anim-in">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-accent-soft text-lg font-semibold text-accent">
          {iniciales || <UserRound size={22} />}
        </span>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-lg font-semibold">{user.nombre}</span>
            <Link
              href="/planes"
              className="rounded-full bg-accent-soft px-2 py-0.5 text-micro font-medium uppercase text-accent transition-opacity hover:opacity-80"
            >
              {user.plan}
            </Link>
          </div>
          <div className="text-sm text-muted">@{user.usuario}</div>
        </div>
        <form action={logoutAction} className="ml-auto">
          <button
            type="submit"
            className="flex items-center gap-2 rounded-app border border-line px-3 py-2 text-sm text-muted transition-colors hover:border-danger hover:text-danger"
          >
            <LogOut size={15} /> Cerrar sesión
          </button>
        </form>
      </div>

      <section className="mb-6 rounded-panel border border-line bg-surface p-5 anim-in">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <Sliders size={15} className="text-accent" /> Preferencias
        </h2>
        <p className="mb-4 text-xs text-muted">
          Nombre, moneda base y qué módulos quieres tener activos.
        </p>
        <PreferenciasForm user={user} />
      </section>

      <section id="notificaciones" className="mb-6 scroll-mt-6 rounded-panel border border-line bg-surface p-5 anim-in">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <Bell size={15} className="text-accent" /> Notificaciones
        </h2>
        <p className="mb-4 text-xs text-muted">
          Elige qué avisos quieres ver. Se muestran en el dashboard; el envío por
          correo llega cuando conectemos el servicio.
        </p>
        <NotificacionesForm user={user} />

        <div className="mt-5 border-t border-line pt-4">
          <h3 className="mb-1 text-sm font-medium">Alertas de la agenda</h3>
          <p className="mb-3 text-xs text-muted">
            Cada alerta define su propia antelación al configurarla. Aquí decides
            cómo te llega cuando Kipu no está a la vista.
          </p>
          <SuscripcionPush
            llavePublica={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null}
            suscrito={suscritoAPush}
          />
        </div>
      </section>

      <section className="rounded-panel border border-line bg-surface p-5 anim-in">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <ShieldCheck size={15} className="text-accent" /> Cambiar contraseña
        </h2>
        <p className="mb-4 text-xs text-muted">
          Ingresa tu contraseña actual para confirmar el cambio.
        </p>
        <CambiarPasswordForm />
      </section>
    </div>
  );
}
