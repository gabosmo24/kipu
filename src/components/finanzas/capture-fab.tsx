"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Plus, X } from "lucide-react";
import MovimientoForm from "./movimiento-form";
import type { FinancialAccount } from "@/lib/finanzas/types";

// Rutas con su propio botón de alta arriba: ahí el flotante estorba.
const SIN_FAB = ["/finanzas/ingresos", "/finanzas/movimientos"];

// Botón flotante de captura rápida, presente en el resto de Finanzas.
export default function CaptureFab({ accounts }: { accounts: FinancialAccount[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  if (SIN_FAB.includes(pathname)) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Captura rápida"
        className="fixed bottom-6 right-6 z-40 grid h-14 w-14 place-items-center rounded-full bg-accent text-accent-fg shadow-lg transition-transform hover:scale-105"
      >
        <Plus size={24} />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <div className="relative m-0 w-full max-w-md rounded-t-2xl bg-bg p-5 sm:m-4 sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold">Captura rápida</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-muted hover:text-text"
                aria-label="Cerrar"
              >
                <X size={18} />
              </button>
            </div>
            <MovimientoForm accounts={accounts} />
          </div>
        </div>
      )}
    </>
  );
}
