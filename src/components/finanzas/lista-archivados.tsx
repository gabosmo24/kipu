"use client";

import { useState, useTransition } from "react";
import { Archive, ChevronRight, RotateCcw, Trash2 } from "lucide-react";
import { useConfirm } from "@/components/ui/confirm";
import { Tarjeta } from "@/components/ui/paneles";

export type ItemArchivado = {
  id: string;
  titulo: string;
  /** La línea de abajo: tipo, institución, cuándo se archivó… */
  detalle: string;
  /** Ya formateado por quien lo llama: aquí no se sabe de monedas. */
  monto?: string;
};

/**
 * Sección plegable de "esto ya no está a la vista, pero no se borró".
 *
 * Existía tres veces —cuentas, ingresos y por cobrar— con ~70 % del código
 * idéntico byte a byte: el mismo encabezado, la misma lista con `divide-y`, el
 * mismo botón de restaurar y el mismo diálogo de borrado. 264 líneas para tres
 * variaciones que solo cambian el título, la ayuda y qué acción se llama.
 */
export default function ListaArchivados({
  titulo,
  ayuda,
  items,
  onRestaurar,
  onBorrar,
  mensajeBorrado,
}: {
  titulo: string;
  /** Por qué están aquí y qué implica. Se lee a la derecha del encabezado. */
  ayuda: string;
  items: ItemArchivado[];
  onRestaurar: (id: string) => void;
  onBorrar: (id: string) => void;
  /** El aviso del diálogo, que cambia según lo que se borre. */
  mensajeBorrado: (item: ItemArchivado) => string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [pending, startTransition] = useTransition();
  const confirmar = useConfirm();

  if (items.length === 0) return null;

  return (
    <Tarjeta padding="none">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className="flex w-full items-center gap-2 px-4 py-3 text-left"
      >
        <ChevronRight
          size={14}
          className={`text-muted transition-transform ${abierto ? "rotate-90" : ""}`}
        />
        <Archive size={15} className="text-muted" />
        <span className="text-sm font-medium">{titulo}</span>
        <span className="rounded-full bg-surface-2 px-1.5 text-micro font-semibold text-muted">
          {items.length}
        </span>
        <span className="ml-auto hidden text-xs text-muted sm:block">{ayuda}</span>
      </button>

      {abierto && (
        <ul className={`divide-y divide-line border-t border-line ${pending ? "opacity-50" : ""}`}>
          {items.map((it) => (
            <li key={it.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{it.titulo}</div>
                <div className="truncate text-xs text-muted">{it.detalle}</div>
              </div>
              {it.monto && (
                <span className="shrink-0 font-mono text-sm text-muted">{it.monto}</span>
              )}
              <button
                type="button"
                onClick={() => startTransition(() => onRestaurar(it.id))}
                className="inline-flex shrink-0 items-center gap-1 rounded-app border border-accent px-2.5 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent-soft"
              >
                <RotateCcw size={13} /> Restaurar
              </button>
              <button
                type="button"
                onClick={() =>
                  confirmar({
                    titulo: "Borrar definitivamente",
                    mensaje: mensajeBorrado(it),
                    peligro: true,
                    confirmLabel: "Borrar para siempre",
                    onConfirm: () => startTransition(() => onBorrar(it.id)),
                  })
                }
                className="area-toque shrink-0 text-muted transition-colors hover:text-danger"
                aria-label={`Borrar ${it.titulo}`}
              >
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Tarjeta>
  );
}
