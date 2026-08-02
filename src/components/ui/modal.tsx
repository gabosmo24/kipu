"use client";

import { createContext, useContext, useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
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

// Modal centrado (overlay). Aparece sobre la pantalla sin empujar el contenido.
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
  const caja = useRef<HTMLDivElement>(null);
  const tituloId = useId();

  useEffect(() => {
    if (!open) return;
    // A quién hay que devolverle el foco al cerrar: si no, el tabulador
    // reaparece al principio de la página y se pierde el sitio donde ibas.
    const previo = document.activeElement as HTMLElement | null;

    const enfocables = () =>
      Array.from(
        caja.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []
      ).filter((el) => el.offsetParent !== null);

    // El primer campo, o el propio diálogo: el foco tiene que entrar al modal,
    // porque si se queda atrás se navega el fondo sin ver nada.
    const primero = enfocables()[0] ?? caja.current;
    primero?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab") return;
      // Trampa de foco: el tabulador da la vuelta dentro del diálogo en vez de
      // irse al contenido de atrás, que sigue ahí pero no se puede usar.
      const items = enfocables();
      if (items.length === 0) return;
      const [ini, fin] = [items[0], items[items.length - 1]];
      const activo = document.activeElement;
      if (e.shiftKey && (activo === ini || !caja.current?.contains(activo))) {
        e.preventDefault();
        fin.focus();
      } else if (!e.shiftKey && activo === fin) {
        e.preventDefault();
        ini.focus();
      }
    };

    window.addEventListener("keydown", onKey);
    // En `documentElement` y no en `body`: el hueco de la barra lo reserva
    // `html { scrollbar-gutter: stable }`, y quitarle el scroll al body rompe
    // esa reserva. La página se ensanchaba 15 px al abrir cualquier modal y
    // todo se recorría de golpe.
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
      previo?.focus?.();
    };
  }, [open, onClose]);

  // En el servidor no hay `document`; los modales siempre arrancan cerrados, así
  // que esto nunca cambia lo que se pinta al hidratar.
  if (!open || typeof document === "undefined") return null;

  // Se monta en el `body` y no donde se declaró: si no, cualquier ancestro con
  // `overflow: hidden` —como las tarjetas— lo recorta.
  return createPortal(
    <div className="fixed inset-0 z-[60] scroll-estable flex items-start justify-center overflow-y-auto p-4 sm:items-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden />
      <div
        ref={caja}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        tabIndex={-1}
        className={`modal-entra relative my-auto w-full ${wide ? "max-w-lg" : "max-w-md"} rounded-grande border border-line bg-surface p-5 shadow-modal`}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={tituloId} className="flex items-center gap-2.5 text-base font-semibold">
            {icon && (
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${TONO[tone]}`}>
                {(() => {
                  const Icon = MODAL_ICONS[icon];
                  return <Icon size={16} />;
                })()}
              </span>
            )}
            {title}
          </h2>
          <button type="button" onClick={onClose} className="area-toque text-muted hover:text-text" aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>
        <ModalCloseCtx.Provider value={onClose}>{children}</ModalCloseCtx.Provider>
      </div>
    </div>,
    document.body
  );
}
