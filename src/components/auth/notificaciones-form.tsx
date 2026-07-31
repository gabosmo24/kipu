"use client";

import { useActionState } from "react";
import { guardarNotificacionesAction, type PrefState } from "@/app/perfil/actions";
import type { Usuario } from "@/lib/auth";

const initial: PrefState = { ok: false, error: null };

const OPCIONES: Array<{ key: string; label: string; detalle: string }> = [
  { key: "pagos", label: "Pagos próximos", detalle: "Tarjetas, créditos y recurrentes por vencer." },
  { key: "pendientes", label: "Pendientes del día", detalle: "Lo que vence hoy en tu lista." },
  { key: "cobros", label: "Cobros por vencer", detalle: "Cuando alguien debería pagarte." },
  { key: "resumen", label: "Resumen semanal", detalle: "Cómo cerró tu semana en finanzas." },
];

export default function NotificacionesForm({ user }: { user: Usuario }) {
  const [state, formAction, pending] = useActionState(guardarNotificacionesAction, initial);
  const activas = new Set(user.notificaciones ?? []);

  return (
    <form action={formAction}>
      <div className="flex flex-col gap-2">
        {OPCIONES.map((o) => (
          <label
            key={o.key}
            className="flex cursor-pointer items-start gap-3 rounded-app border border-line px-3 py-2.5 transition-colors hover:border-accent/50"
          >
            <input
              type="checkbox"
              name="notificaciones"
              value={o.key}
              defaultChecked={activas.has(o.key)}
              className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium">{o.label}</span>
              <span className="block text-xs text-muted">{o.detalle}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50 active:scale-[0.98]"
        >
          {pending ? "Guardando…" : "Guardar avisos"}
        </button>
        {state.ok && <span className="text-sm text-success">Guardado.</span>}
        {state.error && <span role="alert" className="text-sm text-danger">{state.error}</span>}
      </div>
    </form>
  );
}
