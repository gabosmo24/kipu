"use client";

import { useActionState } from "react";
import { guardarPreferenciasAction, type PrefState } from "@/app/perfil/actions";
import { MONEDAS } from "@/lib/finanzas/dominio";
import type { Usuario } from "@/lib/auth";
import Campo, { Grupo, campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";

const initial: PrefState = { ok: false, error: null };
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
      <Campo label="Nombre">
        <input name="nombre" defaultValue={user.nombre} required className={campoCls} />
      </Campo>

      <Campo label="Moneda base">
        <select name="moneda_base" defaultValue={user.moneda_base} className={campoCls}>
          {MONEDAS.map((m) => (
            <option key={m.code} value={m.code}>
              {m.label}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-muted">
          Tu patrimonio se muestra convertido a esta moneda.
        </p>
      </Campo>

      {/* `Grupo` y no `Campo`: son varias casillas, cada una con su etiqueta.
          Un `<label>` alrededor de todas no nombra a ninguna —el nombre se
          calcula concatenando lo de dentro, así que cada casilla se anunciaba
          con el texto de las cinco— y encima quedaban etiquetas anidadas. */}
      <Grupo label="Módulos activos">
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
      </Grupo>

      <MensajeError errores={state.error} />
      {state.ok && (
        <p className="rounded-app bg-success/10 px-3 py-2 text-sm text-success">
          Preferencias guardadas.
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className={clasesBoton()}
      >
        {pending ? "Guardando…" : "Guardar preferencias"}
      </button>
    </form>
  );
}
