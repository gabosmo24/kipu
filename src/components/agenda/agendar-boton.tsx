"use client";

import { useState } from "react";
import { CalendarPlus } from "lucide-react";
import Modal from "@/components/ui/modal";
import AgendarForm from "./agendar-form";

/** Atajo para crear un evento o recordatorio desde cualquier pantalla. */
export default function AgendarBoton({
  label = "Agenda algo",
  variant = "button",
  proyectoId,
}: {
  label?: string;
  /** "button" = botón delineado; "link" = texto discreto. */
  variant?: "button" | "link";
  /** Deja el proyecto preseleccionado (desde la tarjeta del proyecto). */
  proyectoId?: string;
}) {
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={
          variant === "button"
            ? "inline-flex items-center gap-1.5 rounded-app border border-accent px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent-soft active:scale-[0.98]"
            : "inline-flex items-center gap-1 text-xs text-accent hover:opacity-80"
        }
      >
        <CalendarPlus size={variant === "button" ? 14 : 13} /> {label}
      </button>

      <Modal
        open={abierto}
        onClose={() => setAbierto(false)}
        title="Nuevo en tu agenda"
        icon="agenda"
        wide
      >
        <AgendarForm proyectoId={proyectoId} onDone={() => setAbierto(false)} />
      </Modal>
    </>
  );
}
