"use client";

import { useRef, useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { agregarTareaRapida } from "@/app/pendientes/actions";

export default function AgregarPendienteBoton({
  label = "Agrega un pendiente",
  variant = "link",
}: {
  label?: string;
  variant?: "link" | "button";
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    const titulo = inputRef.current?.value.trim();
    if (!titulo) return;
    const fd = new FormData();
    fd.set("titulo", titulo);
    startTransition(async () => {
      await agregarTareaRapida(fd);
      setOpen(false);
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          variant === "button"
            ? "flex items-center gap-1.5 rounded-app bg-accent px-3.5 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover"
            : "text-accent hover:underline"
        }
      >
        {variant === "button" && <Plus size={16} />}
        {label}
      </button>

      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} aria-hidden />
          <div className="anim-in relative w-full max-w-sm rounded-grande border border-line bg-surface p-5 shadow-flotante">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Nuevo pendiente</h2>
              <button type="button" onClick={() => setOpen(false)} className="area-toque text-muted hover:text-text" aria-label="Cerrar">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={guardar}>
              <input
                ref={inputRef}
                autoFocus
                placeholder="¿Qué tienes pendiente?"
                autoComplete="off"
                className="w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent"
              />
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="rounded-app px-3 py-2 text-sm text-muted hover:bg-surface-2">
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
                >
                  {pending ? "Agregando…" : "Agregar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
