"use client";

import { useState } from "react";
import { CreditCard } from "lucide-react";
import type { ResumenPago } from "@/lib/finanzas/queries";
import Modal from "@/components/ui/modal";
import PagoGeneralForm from "./pago-general-form";

/**
 * Atajo desde el alta de ingreso: un ingreso entra a una cuenta de la que
 * dispones, no a una tarjeta. Si lo que querías era pagar la tarjeta, esto te
 * lleva ahí sin salir de la pantalla.
 */
export default function EnlacePago({
  destinos,
  origenes,
}: {
  destinos: ResumenPago[];
  origenes: Array<{ id: string; name: string; balance: number }>;
}) {
  const [open, setOpen] = useState(false);
  if (destinos.length === 0) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 flex w-full items-center justify-center gap-1.5 border-t border-line pt-3 text-xs text-muted transition-colors hover:text-accent"
      >
        <CreditCard size={13} />
        ¿Querías registrar un pago a tarjeta o crédito?
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Registrar pago" icon="out" wide>
        <PagoGeneralForm destinos={destinos} origenes={origenes} />
      </Modal>
    </>
  );
}
