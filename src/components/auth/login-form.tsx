"use client";

import { useActionState } from "react";
import { LogIn, User, Lock } from "lucide-react";
import { loginAction, type LoginState } from "@/app/login/actions";

const initial: LoginState = { error: null };
const fieldCls =
  "w-full rounded-app border border-line bg-surface py-2.5 pl-10 pr-3 text-sm outline-none placeholder:text-muted transition-colors focus:border-accent";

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
          className={fieldCls}
        />
      </div>
      <div className="relative">
        <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          name="password"
          type="password"
          placeholder="Contraseña"
          autoComplete="current-password"
          className={fieldCls}
        />
      </div>

      {state.error && (
        <p role="alert" className="rounded-app bg-danger/10 px-3 py-2 text-sm text-danger">{state.error}</p>
      )}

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
