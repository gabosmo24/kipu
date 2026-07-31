"use client";

import { useActionState } from "react";
import { LogIn, User, Lock } from "lucide-react";
import { loginAction, type LoginState } from "@/app/login/actions";
import { campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";

const initial: LoginState = { error: null };
export default function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, initial);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="relative">
        <User size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          name="usuario"
          placeholder="Usuario"
          autoComplete="username"
          autoFocus
          className={campoCls}
        />
      </div>
      <div className="relative">
        <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          name="password"
          type="password"
          placeholder="Contraseña"
          autoComplete="current-password"
          className={campoCls}
        />
      </div>

      <MensajeError errores={state.error} />

      <button
        type="submit"
        disabled={pending}
        className="mt-1 flex items-center justify-center gap-2 rounded-app bg-accent py-2.5 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-60"
      >
        <LogIn size={16} />
        {pending ? "Entrando…" : "Iniciar sesión"}
      </button>
    </form>
  );
}
