"use client";

import { useActionState } from "react";
import { UserPlus, User, Lock, IdCard } from "lucide-react";
import { registroAction, type RegistroState } from "@/app/registro/actions";
import { campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";

const initial: RegistroState = { error: null };
export default function RegistroForm() {
  const [state, formAction, pending] = useActionState(registroAction, initial);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="relative">
        <IdCard size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input name="nombre" placeholder="Tu nombre" autoComplete="name" autoFocus className={campoCls} />
      </div>
      <div className="relative">
        <User size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input name="usuario" placeholder="Usuario" autoComplete="username" className={campoCls} />
      </div>
      <div className="relative">
        <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input name="password" type="password" placeholder="Contraseña" autoComplete="new-password" className={campoCls} />
      </div>
      <div className="relative">
        <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input name="confirmar" type="password" placeholder="Confirmar contraseña" autoComplete="new-password" className={campoCls} />
      </div>

      <MensajeError errores={state.error} />

      <button
        type="submit"
        disabled={pending}
        className="mt-1 flex items-center justify-center gap-2 rounded-app bg-accent py-2.5 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-60"
      >
        <UserPlus size={16} />
        {pending ? "Creando…" : "Crear cuenta"}
      </button>
    </form>
  );
}
