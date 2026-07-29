"use client";

import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Plus } from "lucide-react";
import Modal from "./modal";

const ICONOS = { plus: Plus, in: ArrowDownLeft, out: ArrowUpRight };

// Botón "+ …" que abre un formulario en un modal centrado.
// `children` es JSX normal (no una función), para poder usarse desde Server
// Components. El formulario de dentro se cierra solo con useModalClose().
export default function BotonModal({
  label,
  title,
  wide = false,
  variant = "primary",
  icon = "plus",
  size = "md",
  children,
}: {
  label: string;
  title: string;
  wide?: boolean;
  variant?: "primary" | "outline";
  /** Ícono del botón; se pasa por nombre porque esto es un Client Component. */
  icon?: keyof typeof ICONOS;
  size?: "md" | "sm";
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const Icon = ICONOS[icon] ?? Plus;
  const cls =
    variant === "primary"
      ? "bg-accent text-accent-fg hover:bg-accent-hover"
      : "border border-line text-muted hover:border-accent hover:text-text";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`flex items-center gap-1.5 rounded-app font-medium transition-colors ${
          size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-2 text-sm"
        } ${cls}`}
      >
        <Icon size={size === "sm" ? 13 : 16} /> {label}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={title} wide={wide}>
        {children}
      </Modal>
    </>
  );
}
