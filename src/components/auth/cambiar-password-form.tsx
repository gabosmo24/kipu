"use client";

import { useActionState, useEffect, useRef } from "react";
import { cambiarPasswordAction, type PasswordState } from "@/app/perfil/actions";

const initial: PasswordState = { ok: false, error: null };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";

export default function CambiarPasswordForm() {
  const [state, formAction, pending] = useActionState(cambiarPasswordAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="flex max-w-sm flex-col gap-3">
      <div>
        <label className="mb-1 block text-xs font-medium text-muted">Contraseña actual</label>
        <input name="actual" type="password" autoComplete="current-password" className={inputCls} />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-muted">Nueva contraseña</label>
        <input name="nueva" type="password" autoComplete="new-password" className={inputCls} />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-muted">Confirmar nueva</label>
        <input name="confirmar" type="password" autoComplete="new-password" className={inputCls} />
      </div>

      {state.error && (
        <p role="alert" className="rounded-app bg-danger/10 px-3 py-2 text-sm text-danger">{state.error}</p>
      )}
      {state.ok && (
        <p className="rounded-app bg-success/10 px-3 py-2 text-sm text-success">
          Contraseña actualizada.
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="mt-1 self-start rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-60"
      >
        {pending ? "Guardando…" : "Cambiar contraseña"}
      </button>
    </form>
  );
}
