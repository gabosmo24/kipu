"use client";

import { createContext, useContext, useEffect } from "react";
import { X } from "lucide-react";

// Cualquier formulario dentro de un Modal puede cerrarlo con useModalClose().
const ModalCloseCtx = createContext<() => void>(() => {});
export function useModalClose() {
  return useContext(ModalCloseCtx);
}

// Modal centrado (overlay). Aparece sobre la pantalla sin empujar el contenido.
export default function Modal({
  open,
  onClose,
  title,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto p-4 sm:items-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden />
      <div
        className={`anim-in relative my-auto w-full ${wide ? "max-w-lg" : "max-w-md"} rounded-2xl border border-line bg-surface p-5 shadow-lg`}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="text-muted hover:text-text" aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>
        <ModalCloseCtx.Provider value={onClose}>{children}</ModalCloseCtx.Provider>
      </div>
    </div>
  );
}
