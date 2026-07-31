"use client";

import { useActionState } from "react";
import { guardarPreferenciasAction, type PrefState } from "@/app/perfil/actions";
import { MONEDAS } from "@/lib/finanzas/dominio";
import type { Usuario } from "@/lib/auth";

const initial: PrefState = { ok: false, error: null };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";

const MODULOS: Array<{ key: string; label: string; desc: string }> = [
  { key: "finanzas", label: "Finanzas", desc: "Cuentas, movimientos, flujo, presupuesto…" },
  { key: "agenda", label: "Agenda", desc: "Citas y compromisos" },
  { key: "pendientes", label: "Pendientes", desc: "Tareas por hacer" },
  { key: "calendario", label: "Calendario", desc: "Vista mensual" },
];

export default function PreferenciasForm({ user }: { user: Usuario }) {
  const [state, formAction, pending] = useActionState(guardarPreferenciasAction, initial);
  const activos = new Set(user.modulos);

  return (
    <form action={formAction} className="max-w-md space-y-5">
      <div>
        <label className="mb-1 block text-xs font-medium text-muted">Nombre</label>
        <input name="nombre" defaultValue={user.nombre} required className={inputCls} />
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-muted">Moneda base</label>
        <select name="moneda_base" defaultValue={user.moneda_base} className={inputCls}>
          {MONEDAS.map((m) => (
            <option key={m.code} value={m.code}>
              {m.label}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-muted">
          Tu patrimonio se muestra convertido a esta moneda.
        </p>
      </div>

      <div>
        <label className="mb-2 block text-xs font-medium text-muted">Módulos activos</label>
        <div className="space-y-2">
          {MODULOS.map((m) => (
            <label
              key={m.key}
              className="flex items-start gap-3 rounded-app border border-line bg-surface px-3 py-2.5"
            >
              <input
                type="checkbox"
                name="modulos"
                value={m.key}
                defaultChecked={activos.has(m.key)}
                className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              />
              <span>
                <span className="block text-sm font-medium">{m.label}</span>
                <span className="block text-xs text-muted">{m.desc}</span>
              </span>
            </label>
          ))}
        </div>
      </div>

      {state.error && (
        <p role="alert" className="rounded-app bg-danger/10 px-3 py-2 text-sm text-danger">{state.error}</p>
      )}
      {state.ok && (
        <p className="rounded-app bg-success/10 px-3 py-2 text-sm text-success">
          Preferencias guardadas.
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-60"
      >
        {pending ? "Guardando…" : "Guardar preferencias"}
      </button>
    </form>
  );
}
