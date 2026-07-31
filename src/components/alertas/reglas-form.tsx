"use client";

import { useActionState, useState } from "react";
import { Bell, BellOff, Smartphone } from "lucide-react";
import { guardarReglaAction, type ReglaState } from "@/app/alertas/reglas-actions";
import {
  metaDeClase,
  type ClaseRegla,
  type ReglaAlerta,
} from "@/lib/alerta-reglas";

const initial: ReglaState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-accent";

/**
 * Una regla = una tarjeta con su interruptor. Se guarda sola al aceptar, y
 * cuando está apagada no se pinta lo demás para no distraer.
 */
function Regla({
  clase,
  objetivoId,
  regla,
  permiso,
  pedirPermiso,
}: {
  clase: ClaseRegla;
  objetivoId?: string;
  regla?: ReglaAlerta;
  permiso: NotificationPermission | "no-soportado";
  pedirPermiso: () => void;
}) {
  const meta = metaDeClase(clase);
  const [state, formAction, pending] = useActionState(guardarReglaAction, initial);
  const [activa, setActiva] = useState(regla?.activa ?? false);
  const [push, setPush] = useState(regla?.push ?? false);

  return (
    <form action={formAction} className="rounded-app border border-line p-3">
      <input type="hidden" name="clase" value={clase} />
      {objetivoId && <input type="hidden" name="objetivo_id" value={objetivoId} />}
      <input type="hidden" name="activa" value={activa ? "1" : "0"} />
      <input type="hidden" name="push" value={push ? "1" : "0"} />

      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={activa}
          onChange={(e) => setActiva(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
        />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{meta.label}</span>
          <span className="block text-xs text-muted">{meta.detalle}</span>
        </span>
      </label>

      {activa && (
        <div className="mt-3 space-y-3 pl-7">
          {meta.porFecha ? (
            <div className="flex items-center gap-2">
              <input
                name="dias_antes"
                type="number"
                min="0"
                max="60"
                defaultValue={regla?.dias_antes ?? 3}
                className={`${inputCls} w-20`}
              />
              <span className="text-xs text-muted">días antes (0 = el mismo día)</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <input
                name="umbral_pct"
                type="number"
                min="1"
                max="100"
                defaultValue={regla?.umbral_pct ?? 80}
                className={`${inputCls} w-20`}
              />
              <span className="text-xs text-muted">% de la línea usada</span>
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={push}
              onChange={(e) => setPush(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            <Smartphone size={13} className={push ? "text-accent" : "text-muted"} />
            <span>También como notificación del sistema</span>
          </label>

          {push && permiso === "default" && (
            <button
              type="button"
              onClick={pedirPermiso}
              className="flex items-center gap-1.5 text-xs text-accent"
            >
              <Bell size={12} /> Falta dar permiso en este navegador
            </button>
          )}
          {push && permiso === "denied" && (
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <BellOff size={12} /> Los avisos están bloqueados en este navegador; se
              reactivan desde el candado de la barra de direcciones.
            </p>
          )}
          {push && permiso === "no-soportado" && (
            <p className="text-xs text-muted">
              Este navegador no muestra notificaciones del sistema.
            </p>
          )}
        </div>
      )}

      <div className="mt-3 flex items-center justify-end gap-3">
        {state.ok && <span className="text-xs text-success">Guardado.</span>}
        {state.errors.length > 0 && (
          <span role="alert" className="text-xs text-danger">{state.errors.join("; ")}</span>
        )}
        <button
          type="submit"
          disabled={pending}
          className="rounded-app border border-line px-3 py-1.5 text-xs font-medium transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </form>
  );
}

export default function ReglasForm({
  clases,
  objetivoId,
  reglas,
  nota,
}: {
  clases: ClaseRegla[];
  objetivoId?: string;
  reglas: ReglaAlerta[];
  nota?: string;
}) {
  const [permiso, setPermiso] = useState<NotificationPermission | "no-soportado">(() =>
    typeof Notification === "undefined" ? "no-soportado" : Notification.permission
  );
  const pedirPermiso = () => Notification.requestPermission().then(setPermiso);

  return (
    <div className="space-y-3">
      {clases.map((c) => (
        <Regla
          key={c}
          clase={c}
          objetivoId={objetivoId}
          regla={reglas.find((r) => r.clase === c)}
          permiso={permiso}
          pedirPermiso={pedirPermiso}
        />
      ))}
      <p className="text-micro leading-snug text-muted">
        {nota ?? "Las alertas se guardan en el historial de Alertas."} La notificación
        del sistema solo llega con Kipu abierto en alguna pestaña.
      </p>
    </div>
  );
}
