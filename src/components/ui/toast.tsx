"use client";

import * as React from "react";
import Link from "next/link";
import { Toast as ToastPrimitive } from "@base-ui/react/toast";
import { CircleCheck, Info, OctagonX, TriangleAlert, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { clasesTonoChip, type ChipTono } from "@/components/ui/chip";

/**
 * Los avisos flotantes de abajo a la derecha, restilados a Kipu.
 *
 * Lo que se conserva de shadcn es lo que no vale la pena escribir: el apilado.
 * Base UI los encima en un montoncito, los abre al pasar el cursor y deja
 * descartarlos deslizando. Antes `avisos.tsx` hacía `slice(-4)` y a partir del
 * quinto **los viejos desaparecían sin avisar**: ni se contaban ni se
 * colapsaban, dejaban de pintarse. Toda esa coreografía vive en las clases
 * `--toast-index` / `--toast-swipe-*` de `Toast`, y por eso quedan tal cual.
 *
 * También cambia la accesibilidad: antes cada aviso llevaba su propio
 * `role="status"` y dos que entraran juntos se pisaban. Base UI mantiene **una
 * sola región** que anuncia todos.
 *
 * Restilado a Kipu: `z-[70]`, que es el escalón de los avisos (modales 60,
 * confirmar 80); radios y sombras de la casa; y los botones con `clasesBoton`
 * en vez del `Button` de shadcn.
 */

const toast = ToastPrimitive.createToastManager();

/** Lo que puede colgar de un aviso: navegar a algún lado o hacer algo. */
export type AccionAviso = {
  label: string;
  href?: string;
  onClick?: () => void;
  icono?: React.ReactNode;
};

/** Lo que Kipu mete en `data` de cada aviso. */
export type DatosAviso = {
  acciones?: AccionAviso[];
  /** Ícono propio; gana sobre el que saldría del tipo. */
  icono?: React.ReactNode;
  tonoIcono?: ChipTono;
};

function ToastProvider({ ...props }: ToastPrimitive.Provider.Props) {
  return <ToastPrimitive.Provider {...props} />;
}

function ToastPortal({ ...props }: ToastPrimitive.Portal.Props) {
  return <ToastPrimitive.Portal data-slot="toast-portal" {...props} />;
}

function ToastViewport({ className, ...props }: ToastPrimitive.Viewport.Props) {
  return (
    <ToastPrimitive.Viewport
      data-slot="toast-viewport"
      className={cn(
        "pointer-events-none fixed inset-x-4 bottom-4 z-[70] mx-auto w-auto max-w-sm outline-none sm:right-4 sm:left-auto sm:mx-0 sm:w-full",
        className
      )}
      {...props}
    />
  );
}

function Toast({ className, ...props }: ToastPrimitive.Root.Props) {
  return (
    <ToastPrimitive.Root
      data-slot="toast"
      className={cn(
        "group/toast pointer-events-auto absolute right-0 bottom-0 z-[calc(1000-var(--toast-index))] w-full origin-bottom rounded-app border border-line bg-surface text-text shadow-flotante will-change-transform outline-none select-none",
        // De aquí para abajo es la coreografía del apilado, tal como la trae
        // Base UI: el índice decide cuánto se encoge y cuánto asoma cada uno.
        "[--gap:0.75rem] [--height:var(--toast-frontmost-height,var(--toast-height))] [--offset-y:calc(var(--toast-offset-y)*-1+calc(var(--toast-index)*var(--gap)*-1)+var(--toast-swipe-movement-y))] [--peek:0.75rem] [--scale:calc(max(0,1-(var(--toast-index)*0.1)))] [--shrink:calc(1-var(--scale))]",
        "h-(--height) [transform:translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)-(var(--toast-index)*var(--peek))-(var(--shrink)*var(--height))))_scale(var(--scale))] [transition:transform_500ms_cubic-bezier(0.22,1,0.36,1),opacity_500ms,height_150ms]",
        "after:absolute after:top-full after:left-0 after:h-[calc(var(--gap)+1px)] after:w-full after:content-['']",
        "data-expanded:h-(--toast-height) data-expanded:[transform:translateX(var(--toast-swipe-movement-x))_translateY(var(--offset-y))]",
        "data-limited:opacity-0 data-starting-style:[transform:translateY(150%)]",
        "[&[data-ending-style]:not([data-limited]):not([data-swipe-direction])]:[transform:translateY(150%)]",
        "data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]",
        "data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]",
        "data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]",
        "data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]",
        "data-expanded:data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]",
        "data-expanded:data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]",
        "data-expanded:data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]",
        "data-expanded:data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]",
        className
      )}
      {...props}
    />
  );
}

function ToastContent({ className, ...props }: ToastPrimitive.Content.Props) {
  return (
    <ToastPrimitive.Content
      data-slot="toast-content"
      className={cn(
        "flex h-full items-start gap-2.5 overflow-hidden p-3 transition-opacity duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] data-behind:opacity-0 data-expanded:opacity-100",
        className
      )}
      {...props}
    />
  );
}

function ToastTitle({ className, ...props }: ToastPrimitive.Title.Props) {
  return (
    <ToastPrimitive.Title
      data-slot="toast-title"
      className={cn("truncate text-sm font-medium", className)}
      {...props}
    />
  );
}

function ToastDescription({ className, ...props }: ToastPrimitive.Description.Props) {
  return (
    <ToastPrimitive.Description
      data-slot="toast-description"
      className={cn("mt-0.5 truncate text-xs text-muted", className)}
      {...props}
    />
  );
}

function ToastClose({ className, ...props }: ToastPrimitive.Close.Props) {
  return (
    <ToastPrimitive.Close
      data-slot="toast-close"
      aria-label="Descartar aviso"
      className={cn("shrink-0 text-muted transition-colors hover:text-text", className)}
      {...props}
    >
      <X size={14} />
    </ToastPrimitive.Close>
  );
}

/** El círculo del ícono. Mismo lenguaje que el del modal y el de confirmar. */
const ICONO_POR_TIPO: Record<string, { nodo: React.ReactNode; tono: ChipTono }> = {
  success: { nodo: <CircleCheck size={14} />, tono: "success" },
  info: { nodo: <Info size={14} />, tono: "accent" },
  warning: { nodo: <TriangleAlert size={14} />, tono: "warning" },
  error: { nodo: <OctagonX size={14} />, tono: "danger" },
};

function ToastIcon({ tipo, datos }: { tipo: string | undefined; datos?: DatosAviso }) {
  const porTipo = tipo ? ICONO_POR_TIPO[tipo] : undefined;
  const nodo = datos?.icono ?? porTipo?.nodo;
  if (!nodo) return null;
  const tono = datos?.tonoIcono ?? porTipo?.tono ?? "neutro";
  return (
    <span
      data-slot="toast-icon"
      className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${clasesTonoChip(tono)}`}
    >
      {nodo}
    </span>
  );
}

/**
 * Las acciones van como fila de enlaces y no como el `ToastAction` de Base UI,
 * que admite uno solo: un aviso de alerta trae "Ver", "Todas las alertas" y a
 * veces el permiso de notificaciones.
 */
function ToastAcciones({
  acciones,
  alCerrar,
}: {
  acciones: AccionAviso[];
  alCerrar: () => void;
}) {
  if (acciones.length === 0) return null;
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
      {acciones.map((a, i) =>
        a.href ? (
          <Link
            key={a.label}
            href={a.href}
            onClick={alCerrar}
            className={`flex items-center gap-1 whitespace-nowrap text-xs ${
              i === 0 ? "font-medium text-accent" : "text-muted hover:text-text"
            }`}
          >
            {a.icono}
            {a.label}
          </Link>
        ) : (
          <button
            key={a.label}
            type="button"
            onClick={a.onClick}
            className="flex items-center gap-1 whitespace-nowrap text-xs text-muted transition-colors hover:text-text"
          >
            {a.icono}
            {a.label}
          </button>
        )
      )}
    </div>
  );
}

function ToastList() {
  const { toasts, close } = ToastPrimitive.useToastManager();

  return toasts.map((item) => {
    const datos = item.data as DatosAviso | undefined;
    return (
      <Toast key={item.id} toast={item}>
        <ToastContent>
          <ToastIcon tipo={item.type} datos={datos} />
          <div className="min-w-0 flex-1">
            <ToastTitle />
            <ToastDescription />
            {datos?.acciones && (
              <ToastAcciones acciones={datos.acciones} alCerrar={() => close(item.id)} />
            )}
          </div>
          <ToastClose />
        </ToastContent>
      </Toast>
    );
  });
}

function Toaster({ children, toastManager = toast, ...props }: ToastPrimitive.Provider.Props) {
  return (
    <ToastProvider toastManager={toastManager} {...props}>
      {children}
      <ToastPortal>
        <ToastViewport>
          <ToastList />
        </ToastViewport>
      </ToastPortal>
    </ToastProvider>
  );
}

const useToastManager = ToastPrimitive.useToastManager;

export {
  Toaster,
  Toast,
  ToastClose,
  ToastContent,
  ToastDescription,
  ToastPortal,
  ToastProvider,
  ToastTitle,
  ToastViewport,
  toast,
  useToastManager,
};
