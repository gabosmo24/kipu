"use client";

import { toast } from "@/components/ui/toast";

/**
 * El acuse de "ya quedó".
 *
 * Kipu no daba ninguno: se cerraba el modal, `revalidatePath` refrescaba la
 * lista, y eso era todo. Cuando lo que guardaste no se ve en la pantalla donde
 * estás —un movimiento capturado desde el dashboard, una regla de alerta— no
 * quedaba manera de saber si había pasado algo.
 *
 * Cuatro segundos y no los cinco de fábrica: es un acuse, no un mensaje que
 * haya que leer con calma; lo que importa ya está en la pantalla de atrás.
 *
 * Para los avisos que **no** se pueden perder —las alertas de la agenda y los
 * pagos— está `alertas/avisos.tsx`, que los pone sin caducidad.
 */
const SEGUNDOS = 4000;

export const avisar = {
  /** Se guardó, se creó, se borró. */
  exito(titulo: string, descripcion?: string) {
    return toast.add({ type: "success", title: titulo, description: descripcion, timeout: SEGUNDOS });
  },
  /** No se pudo. Va con `priority: "high"` para que un lector lo interrumpa. */
  error(titulo: string, descripcion?: string) {
    return toast.add({
      type: "error",
      title: titulo,
      description: descripcion,
      timeout: SEGUNDOS,
      priority: "high",
    });
  },
  /** Pasó algo que conviene saber, pero no es ni logro ni falla. */
  info(titulo: string, descripcion?: string) {
    return toast.add({ type: "info", title: titulo, description: descripcion, timeout: SEGUNDOS });
  },
};
