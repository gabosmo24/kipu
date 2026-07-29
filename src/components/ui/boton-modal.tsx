"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import Modal from "./modal";

// Botón "+ …" que abre un formulario en un modal centrado.
// `children` es JSX normal (no una función), para poder usarse desde Server
// Components. El formulario de dentro se cierra solo con useModalClose().
export default function BotonModal({
  label,
  title,
  wide = false,
  variant = "primary",
  children,
}: {
  label: string;
  title: string;
  wide?: boolean;
  variant?: "primary" | "outline";
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const cls =
    variant === "primary"
      ? "bg-accent text-accent-fg hover:bg-accent-hover"
      : "border border-line text-muted hover:border-accent hover:text-text";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`flex items-center gap-1.5 rounded-app px-3.5 py-2 text-sm font-medium transition-colors ${cls}`}
      >
        <Plus size={16} /> {label}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={title} wide={wide}>
        {children}
      </Modal>
    </>
  );
}
