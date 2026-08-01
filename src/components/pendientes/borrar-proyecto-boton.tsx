"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { borrarProyectoAction } from "@/app/pendientes/actions";
import { useConfirm } from "@/components/ui/confirm";

export default function BorrarProyectoBoton({
  id,
  nombre,
  compacto = false,
}: {
  id: string;
  nombre: string;
  compacto?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const confirmar = useConfirm();

  const pedir = () =>
    confirmar({
      mensaje: `¿Borrar el proyecto "${nombre}"? Sus pendientes quedarán sin proyecto (no se borran).`,
      peligro: true,
      confirmLabel: "Borrar proyecto",
      onConfirm: () =>
        startTransition(async () => {
          await borrarProyectoAction(id);
          router.refresh();
        }),
    });

  if (compacto) {
    return (
      <button
        type="button"
        disabled={pending}
        onClick={pedir}
        aria-label={`Borrar ${nombre}`}
        className="area-toque shrink-0 text-muted opacity-60 transition-opacity hover:text-danger hover:opacity-100 group-hover:opacity-100"
      >
        <Trash2 size={15} />
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={pending}
      onClick={pedir}
      className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 text-sm text-muted transition-colors hover:border-danger hover:text-danger"
    >
      <Trash2 size={13} /> Borrar proyecto
    </button>
  );
}
