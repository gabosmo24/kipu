"use client";

import { useTransition } from "react";
import { CheckCheck } from "lucide-react";
import { marcarTodasLeidasAction } from "@/app/alertas/actions";

/** Marca lo que se está viendo: si hay filtro activo, solo ese tipo. */
export default function MarcarTodas({ tipo }: { tipo?: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => marcarTodasLeidasAction(tipo))}
      className="inline-flex items-center gap-1.5 rounded-app border border-line px-3 py-2 text-sm font-medium transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
    >
      <CheckCheck size={15} />
      {pending ? "Marcando…" : tipo ? "Marcar estas como leídas" : "Marcar todas como leídas"}
    </button>
  );
}
