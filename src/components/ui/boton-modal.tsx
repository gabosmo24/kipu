"use client";

import { useState } from "react";
import Modal, { MODAL_ICONS, type ModalIcon, type ModalTone } from "./modal";

// Botón "+ …" que abre un formulario en un modal centrado.
// `children` es JSX normal (no una función), para poder usarse desde Server
// Components. El formulario de dentro se cierra solo con useModalClose().
export default function BotonModal({
  label,
  title,
  wide = false,
  variant = "primary",
  icon = "plus",
  tone = "accent",
  size = "md",
  activo = false,
  activoTitulo,
  children,
}: {
  label: string;
  title: string;
  wide?: boolean;
  variant?: "primary" | "outline";
  /** Ícono del botón y del modal; por nombre, porque esto es Client Component. */
  icon?: ModalIcon;
  /** Color del botón y del ícono del modal. */
  tone?: ModalTone;
  size?: "md" | "sm";
  /** Lo de atrás está encendido: el ícono se pinta en ámbar para que se note
   *  sin abrir el modal. */
  activo?: boolean;
  /** Qué está encendido. Va como `title` porque el color solo no informa: hay
   *  quien no lo distingue. */
  activoTitulo?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const Icon = MODAL_ICONS[icon] ?? MODAL_ICONS.plus;
  const OUTLINE: Record<ModalTone, string> = {
    accent: "border border-line text-muted hover:border-accent hover:text-text",
    success: "border border-success/40 text-success hover:bg-success/10",
    danger: "border border-danger/40 text-danger hover:bg-danger/10",
  };
  const PRIMARY: Record<ModalTone, string> = {
    accent: "bg-accent text-accent-fg hover:bg-accent-hover",
    success: "bg-success text-white hover:opacity-90",
    danger: "bg-danger text-white hover:opacity-90",
  };
  const cls = variant === "primary" ? PRIMARY[tone] : OUTLINE[tone];
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={activo ? activoTitulo : undefined}
        className={`flex items-center gap-1.5 rounded-app font-medium transition-colors active:scale-[0.98] ${
          size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-2 text-sm"
        } ${cls}`}
      >
        <Icon
          size={size === "sm" ? 13 : 16}
          className={activo ? "text-warning" : undefined}
        />{" "}
        {label}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        wide={wide}
        icon={icon}
        tone={tone}
      >
        {children}
      </Modal>
    </>
  );
}
