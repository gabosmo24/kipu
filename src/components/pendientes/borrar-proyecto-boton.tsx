"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { borrarProyectoAction } from "@/app/pendientes/actions";
import { useConfirm } from "@/components/ui/confirm";

export default function BorrarProyectoBoton({ id, nombre }: { id: string; nombre: string }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const confirmar = useConfirm();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        confirmar({
          mensaje: `¿Borrar el proyecto "${nombre}"? Sus pendientes quedarán sin proyecto (no se borran).`,
          peligro: true,
          confirmLabel: "Borrar proyecto",
          onConfirm: () =>
            startTransition(async () => {
              await borrarProyectoAction(id);
              router.push("/pendientes");
            }),
        })
      }
      className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 text-sm text-muted transition-colors hover:border-danger hover:text-danger"
    >
      <Trash2 size={13} /> Borrar proyecto
    </button>
  );
}
