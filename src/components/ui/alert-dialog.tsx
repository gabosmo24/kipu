"use client";

import * as React from "react";
import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";

import { cn } from "@/lib/utils";
import { clasesBoton, type BotonTono } from "@/components/ui/boton";

/**
 * El diálogo de confirmación de shadcn, restilado a Kipu. Lo usa
 * `ConfirmProvider`; casi nunca se toca directo.
 *
 * La diferencia de fondo con `dialog.tsx` no es de aspecto sino de conducta:
 * un `AlertDialog` **no se cierra al hacer clic fuera**, y en Base UI eso no es
 * configurable —`disablePointerDismissal` está omitido de sus props a
 * propósito—. Es la regla de la APG: un diálogo que interrumpe para pedir una
 * decisión con consecuencias no debe poder descartarse de un manotazo. Escape y
 * el botón Cancelar siguen siendo las dos salidas.
 *
 * Del archivo que generó shadcn se quitó lo que Kipu no usa: las variantes de
 * tamaño y la rejilla que recoloca el ícono según el ancho. Aquí el ícono va
 * siempre a la izquierda del texto, que es como se ve en toda la app.
 */

function AlertDialog({ ...props }: AlertDialogPrimitive.Root.Props) {
  return <AlertDialogPrimitive.Root data-slot="alert-dialog" {...props} />;
}

function AlertDialogTrigger({ ...props }: AlertDialogPrimitive.Trigger.Props) {
  return <AlertDialogPrimitive.Trigger data-slot="alert-dialog-trigger" {...props} />;
}

function AlertDialogPortal({ ...props }: AlertDialogPrimitive.Portal.Props) {
  return <AlertDialogPrimitive.Portal data-slot="alert-dialog-portal" {...props} />;
}

function AlertDialogOverlay({ className, ...props }: AlertDialogPrimitive.Backdrop.Props) {
  return (
    <AlertDialogPrimitive.Backdrop
      data-slot="alert-dialog-overlay"
      // `z-[80]`: por encima de los modales (60) y de los avisos (70).
      // Confirmar siempre gana, que para eso interrumpe.
      className={cn(
        "fixed inset-0 z-[80] bg-black/40 supports-[backdrop-filter]:backdrop-blur-sm",
        className
      )}
      {...props}
    />
  );
}

function AlertDialogContent({ className, ...props }: AlertDialogPrimitive.Popup.Props) {
  return (
    <AlertDialogPortal>
      <AlertDialogOverlay />
      <div
        className="fixed inset-0 z-[80] flex items-center justify-center px-4"
        // Mismo motivo que en `dialog.tsx`: el portal manda sus eventos al
        // padre de React. Un confirmar disparado desde dentro de una tarjeta
        // dejaría escapar el clic al `onClick` que la hace navegar.
        onClick={(e) => e.stopPropagation()}
      >
        <AlertDialogPrimitive.Popup
          data-slot="alert-dialog-content"
          className={cn(
            "modal-entra relative w-full max-w-sm rounded-grande border border-line bg-surface p-5 shadow-modal outline-none",
            className
          )}
          {...props}
        />
      </div>
    </AlertDialogPortal>
  );
}

function AlertDialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-header"
      className={cn("flex items-start gap-3", className)}
      {...props}
    />
  );
}

function AlertDialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn("mt-5 flex justify-end gap-2", className)}
      {...props}
    />
  );
}

/** El círculo del ícono. El tono lo pone quien lo usa. */
function AlertDialogMedia({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="alert-dialog-media"
      className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full", className)}
      {...props}
    />
  );
}

function AlertDialogTitle({ className, ...props }: AlertDialogPrimitive.Title.Props) {
  return (
    <AlertDialogPrimitive.Title
      data-slot="alert-dialog-title"
      className={cn("text-sm font-semibold", className)}
      {...props}
    />
  );
}

function AlertDialogDescription({ className, ...props }: AlertDialogPrimitive.Description.Props) {
  return (
    <AlertDialogPrimitive.Description
      data-slot="alert-dialog-description"
      className={cn("mt-1 text-sm text-muted", className)}
      {...props}
    />
  );
}

/**
 * El botón que ejecuta. El tono va como prop y no como clase encima: si se
 * pasara por `className`, `bg-danger` ganaría en reposo pero el
 * `hover:bg-accent-hover` de la base seguiría vivo, y el botón rojo se pondría
 * índigo al pasarle el cursor.
 */
function AlertDialogAction({
  className,
  tono = "accent",
  ...props
}: React.ComponentProps<"button"> & { tono?: BotonTono }) {
  return (
    <button
      type="button"
      data-slot="alert-dialog-action"
      className={cn(clasesBoton("primario", tono), className)}
      {...props}
    />
  );
}

function AlertDialogCancel({ className, ...props }: AlertDialogPrimitive.Close.Props) {
  return (
    <AlertDialogPrimitive.Close
      data-slot="alert-dialog-cancel"
      className={cn(clasesBoton("texto"), className)}
      {...props}
    />
  );
}

export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTitle,
  AlertDialogTrigger,
};
