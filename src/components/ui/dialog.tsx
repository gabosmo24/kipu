"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { clasesBoton } from "@/components/ui/boton";

/**
 * El diálogo de shadcn, restilado a Kipu.
 *
 * Lo que se conserva de shadcn es lo que valía la pena: Base UI por debajo, que
 * es quien atrapa el foco, lo devuelve al cerrar, deja inerte el fondo para los
 * lectores de pantalla, bloquea el scroll y cablea el ARIA. Eso estaba escrito a
 * mano en `modal.tsx` y tenía huecos (ver el comentario de allá).
 *
 * Lo que se cambió, porque el archivo es nuestro y ese es el trato de shadcn:
 * - **Los colores** salen de la paleta de Kipu, no de la suya.
 * - **`z-[60]`**, que es el escalón de los modales aquí (avisos 70, confirmar
 *   80). shadcn trae 50 y se metería por debajo de la barra lateral.
 * - **La caja va dentro de un contenedor con scroll** en vez de centrada con
 *   `translate`. Con `translate` un formulario más alto que la pantalla se corta
 *   por arriba y por abajo sin poder recorrerlo, y aquí hay varios así.
 * - **Sin `backdrop-blur`**: cuesta caro en móvil y no es el lenguaje de Kipu.
 *
 * Casi siempre no se usa esto directo sino `Modal`, que le pone el encabezado
 * con ícono y tono.
 */

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({ className, ...props }: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        // El desenfoque va detrás de `supports-[]` a propósito: donde no hay
        // `backdrop-filter` la capa oscura sola sigue haciendo su trabajo, y no
        // se queda un fondo a medias. El velo negro no baja al agregarlo —lo
        // que estorba de un tablero de finanzas son las CIFRAS, y el desenfoque
        // es justo lo que las vuelve ilegibles sin apagar la pantalla entera—.
        "fixed inset-0 z-[60] bg-black/40 supports-[backdrop-filter]:backdrop-blur-sm",
        className
      )}
      {...props}
    />
  );
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  alCerrar,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean;
  /**
   * Cerrar al tocar fuera. Va como prop y no lo resuelve Base UI por su cuenta
   * —de ahí el `disablePointerDismissal` de `Modal`— por lo que se explica
   * abajo.
   */
  alCerrar?: () => void;
}) {
  // Dónde empezó el gesto. Si arrancó DENTRO de la caja no cierra, aunque el
  // dedo se levante fuera: seleccionar el texto de un campo y soltar en el
  // margen es un gesto normal, y cerraría el formulario con todo lo escrito.
  const empezoFuera = React.useRef(false);

  return (
    <DialogPortal>
      <DialogOverlay />
      {/* La caja no se centra sola: vive dentro de esta lámina con scroll, que
          es lo que deja recorrer un formulario más alto que la pantalla. En
          móvil se pega arriba (`items-start`) porque centrado quedaría con el
          teclado encima. */}
      <div
        className="scroll-estable fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto p-4 sm:items-center"
        onPointerDown={(e) => {
          empezoFuera.current = e.target === e.currentTarget;
        }}
        onClick={(e) => {
          // **El portal manda sus eventos al padre de REACT, no al del DOM.**
          // El modal se declara dentro de la tarjeta (ver `acciones-tarjeta`),
          // así que sin esto el clic sale del diálogo y llega al `onClick` de
          // la tarjeta —`plastico.tsx` navega ahí con `router.push`— y cerrar
          // el modal te metía a la cuenta. En el DOM el clic sí moría aquí,
          // que es lo que despistaba: hay que cortarlo en el árbol de React.
          // `alClicDeFila` tampoco lo frena: solo ignora clics sobre
          // controles, y esta lámina es un `div` pelón.
          e.stopPropagation();

          // Cierra con el `click` completo y no en `pointerdown`, que es
          // cuando lo haría Base UI: desmontándose en `pointerdown`, el
          // `click` posterior aterriza en lo que quedó destapado.
          if (e.target === e.currentTarget && empezoFuera.current) alCerrar?.();
        }}
      >
        <DialogPrimitive.Popup
          data-slot="dialog-content"
          className={cn(
            "modal-entra relative my-auto w-full max-w-md rounded-grande border border-line bg-surface p-5 shadow-modal outline-none",
            className
          )}
          {...props}
        >
          {children}
          {showCloseButton && (
            <DialogPrimitive.Close
              data-slot="dialog-close"
              aria-label="Cerrar"
              className="area-toque absolute right-4 top-4 text-muted hover:text-text"
            >
              <XIcon size={18} />
            </DialogPrimitive.Close>
          )}
        </DialogPrimitive.Popup>
      </div>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div data-slot="dialog-header" className={cn("flex flex-col gap-2", className)} {...props} />
  );
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean;
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        // `bg-surface-2` y no `bg-muted`: aquí `muted` es color de TEXTO gris.
        "-mx-5 -mb-5 mt-5 flex flex-col-reverse gap-2 rounded-b-grande border-t border-line bg-surface-2/50 p-4 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close className={clasesBoton("contorno")}>Cancelar</DialogPrimitive.Close>
      )}
    </div>
  );
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-base font-semibold", className)}
      {...props}
    />
  );
}

function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-sm text-muted", className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
