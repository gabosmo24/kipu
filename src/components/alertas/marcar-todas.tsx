"use client";

import { useTransition } from "react";
import { CheckCheck } from "lucide-react";
import { marcarTodasLeidasAction } from "@/app/alertas/actions";
import { clasesBoton } from "@/components/ui/boton";

/** Marca lo que se está viendo: si hay filtro activo, solo ese tipo. */
export default function MarcarTodas({ tipo }: { tipo?: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => marcarTodasLeidasAction(tipo))}
      className={clasesBoton("contorno")}
    >
      <CheckCheck size={15} />
      {pending ? "Marcando…" : tipo ? "Marcar estas como leídas" : "Marcar todas como leídas"}
    </button>
  );
}
