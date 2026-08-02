"use client";

import { useActionState, useEffect, useRef } from "react";
import { cambiarPasswordAction, type PasswordState } from "@/app/perfil/actions";
import { campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { avisar } from "@/components/ui/avisar";

const initial: PasswordState = { ok: false, error: null };
export default function CambiarPasswordForm() {
  const [state, formAction, pending] = useActionState(cambiarPasswordAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      avisar.exito("Contraseña actualizada");
    }
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="flex max-w-sm flex-col gap-3">
      <div>
        <label className="mb-1 block text-xs font-medium text-muted">Contraseña actual</label>
        <input name="actual" type="password" autoComplete="current-password" className={campoCls} />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-muted">Nueva contraseña</label>
        <input name="nueva" type="password" autoComplete="new-password" className={campoCls} />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-muted">Confirmar nueva</label>
        <input name="confirmar" type="password" autoComplete="new-password" className={campoCls} />
      </div>

      <MensajeError errores={state.error} />
      {state.ok && (
        <p className="rounded-app bg-success/10 px-3 py-2 text-sm text-success">
          Contraseña actualizada.
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className={`${clasesBoton()} mt-1 self-start`}
      >
        {pending ? "Guardando…" : "Cambiar contraseña"}
      </button>
    </form>
  );
}
