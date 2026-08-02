"use client";

import { createContext, useContext } from "react";
import {
  ArrowDownLeft,
  CalendarPlus,
  Bell,
  ArrowUpRight,
  CreditCard,
  HandCoins,
  LineChart,
  Pencil,
  Plus,
  Repeat,
  Target,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogClose } from "@/components/ui/dialog";

// Íconos por nombre: el Modal es Client Component y no puede recibir funciones
// desde un Server Component.
export const MODAL_ICONS = {
  plus: Plus,
  in: ArrowDownLeft,
  out: ArrowUpRight,
  cobrar: HandCoins,
  espejo: Users,
  recurrente: Repeat,
  pronostico: LineChart,
  tarjeta: CreditCard,
  cuenta: Wallet,
  objetivo: Target,
  editar: Pencil,
  agenda: CalendarPlus,
  recordatorio: Bell,
} as const;

export type ModalIcon = keyof typeof MODAL_ICONS;
export type ModalTone = "accent" | "success" | "danger";

const TONO: Record<ModalTone, string> = {
  accent: "bg-accent-soft text-accent",
  success: "bg-success/10 text-success",
  danger: "bg-danger/10 text-danger",
};

// Cualquier formulario dentro de un Modal puede cerrarlo con useModalClose().
const ModalCloseCtx = createContext<() => void>(() => {});
export function useModalClose() {
  return useContext(ModalCloseCtx);
}

/**
 * Modal centrado. Aparece sobre la pantalla sin empujar el contenido.
 *
 * El comportamiento —trampa de foco, devolverlo al cerrar, Escape, bloquear el
 * scroll, dejar inerte el fondo y el ARIA— lo pone Base UI a través de
 * `ui/dialog.tsx`. Antes estaba escrito aquí a mano y tenía cuatro huecos:
 *
 * 1. La trampa de foco descartaba lo oculto con `offsetParent !== null`, pero
 *    un elemento en `position: fixed` **también** tiene `offsetParent` nulo, así
 *    que cualquier control fijo dentro del modal quedaba fuera del tabulador.
 * 2. El fondo no quedaba inerte: el tabulador no llegaba, pero un lector de
 *    pantalla seguía recorriendo la página de atrás.
 * 3. Dos modales encimados se peleaban por `documentElement.style.overflow`: al
 *    cerrar el de adentro lo limpiaba con el de afuera todavía abierto.
 * 4. No compensaba el ancho de la barra de scroll al bloquearla (aquí no se
 *    notaba porque `scrollbar-gutter: stable` ya reserva el hueco, pero
 *    dependía de eso).
 *
 * La API no cambió: los 33 sitios que lo usan siguen igual.
 */
export default function Modal({
  open,
  onClose,
  title,
  children,
  wide = false,
  icon,
  tone = "accent",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
  /** Ícono a la izquierda del título, para ubicar de un vistazo qué se captura. */
  icon?: ModalIcon;
  tone?: ModalTone;
}) {
  const Icon = icon ? MODAL_ICONS[icon] : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(abierto) => {
        if (!abierto) onClose();
      }}
      // Base UI cierra en `pointerdown`, y eso desmontaba el velo antes de que
      // llegara el `click`: el clic terminaba en lo que quedaba debajo. Cerrar
      // fuera lo maneja `DialogContent` con `alCerrar`, ya con el clic entero.
      disablePointerDismissal
    >
      <DialogContent
        // La cruz va en el renglón del título, no flotando en la esquina.
        showCloseButton={false}
        alCerrar={onClose}
        className={wide ? "max-w-lg" : "max-w-md"}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <DialogTitle className="flex items-center gap-2.5">
            {Icon && (
              <span
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${TONO[tone]}`}
              >
                <Icon size={16} />
              </span>
            )}
            {title}
          </DialogTitle>
          <DialogClose className="area-toque text-muted hover:text-text" aria-label="Cerrar">
            <X size={18} />
          </DialogClose>
        </div>
        <ModalCloseCtx.Provider value={onClose}>{children}</ModalCloseCtx.Provider>
      </DialogContent>
    </Dialog>
  );
}
