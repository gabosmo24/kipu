"use client";

import { useTransition } from "react";
import ListaOrdenable from "@/components/ui/lista-ordenable";
import { reordenarTareasAction } from "@/app/pendientes/actions";

/**
 * Los pendientes por hacer, acomodables a mano.
 *
 * Solo los abiertos: los completados van al final por definición, y darles un
 * orden propio no diría nada.
 */
export default function PendientesOrdenables({
  tareas,
}: {
  tareas: Array<{ id: string; nodo: React.ReactNode }>;
}) {
  const [, startTransition] = useTransition();
  return (
    <ListaOrdenable
      zona="pendiente"
      className="flex flex-col gap-2"
      itemClassName="list-none"
      items={tareas}
      onOrden={(ids) =>
        startTransition(() => reordenarTareasAction(ids.map(Number)))
      }
    />
  );
}
