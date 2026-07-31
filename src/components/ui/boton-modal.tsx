"use client";

import { useState } from "react";
import Modal, { MODAL_ICONS, type ModalIcon, type ModalTone } from "./modal";
import { clasesBoton } from "./boton";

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
  // La matriz vive en `boton.tsx`: tenerla aquí era la razón de que fuera de
  // los modales el mismo botón se rehiciera a mano.
  const cls = clasesBoton(variant === "primary" ? "primario" : "contorno", tone, size === "sm" ? "sm" : "md");
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={activo ? activoTitulo : undefined}
        className={cls}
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
