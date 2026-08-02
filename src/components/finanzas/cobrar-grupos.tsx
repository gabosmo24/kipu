"use client";

import { useTransition } from "react";
import { mxn } from "@/lib/finanzas/dominio";
import ListaOrdenable, { Asa } from "@/components/ui/lista-ordenable";
import {
  reordenarCobrosAction,
  reordenarDeudoresAction,
} from "@/app/finanzas/cobrar/actions";

/**
 * Los por-cobrar de una sección, agrupados por deudor y acomodables en dos
 * niveles: los cobros dentro de su deudor, y los deudores entre sí.
 *
 * Son dos listas independientes y no una anidada de las que se pasan cosas: un
 * cobro no puede cambiar de deudor arrastrándolo, porque eso no sería mover de
 * lugar sino decir que ahora te debe otra persona. Para eso está editarlo.
 */
export default function CobrarGrupos({
  seccion,
  grupos,
}: {
  /** El tipo de por-cobrar, o "todos" cuando se ven juntos: el orden de los
   *  deudores se guarda por sección. */
  seccion: string;
  grupos: Array<{
    deudor: string;
    total: number;
    /** Cada por-cobrar ya pintado, con su id al lado. */
    items: Array<{ id: string; nodo: React.ReactNode }>;
  }>;
}) {
  const [, startTransition] = useTransition();

  return (
    <ListaOrdenable
      zona={`deudor-${seccion}`}
      as="div"
      className="space-y-4"
      onOrden={(nombres) => startTransition(() => reordenarDeudoresAction(seccion, nombres))}
      items={grupos.map((g) => ({
        // El deudor se identifica por su nombre: es la clave de su tabla.
        id: g.deudor,
        nodo: (
          <>
            <div className="mb-1.5 flex items-center gap-2 px-1">
              <Asa size={13} className="-ml-1 h-6 w-6" />
              <span className="text-xs font-medium text-muted">{g.deudor}</span>
              <span className="h-px flex-1 bg-line" />
              <span className="font-mono text-micro text-muted">{mxn(g.total)}</span>
            </div>
            <ListaOrdenable
              zona={`cobro-${seccion}-${g.deudor}`}
              className="flex flex-col gap-2"
              itemClassName="list-none"
              onOrden={(ids) => startTransition(() => reordenarCobrosAction(ids))}
              items={g.items}
            />
          </>
        ),
      }))}
    />
  );
}
