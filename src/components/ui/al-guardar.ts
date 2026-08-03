"use client";

import { useEffect, useRef } from "react";

/**
 * Corre una vez por cada guardado exitoso. **Una.**
 *
 * El efecto que tenían los formularios —`useEffect(() => { if (state.ok) …`—
 * se disparaba dos veces. Sus dependencias incluyen `onDone` y `cerrarModal`,
 * que los padres pasan como flechas en línea (`onDone={() => setEditar(false)}`),
 * así que la primera pasada cierra el modal, el padre re-renderiza, esas
 * flechas nacen de nuevo con otra identidad y el efecto vuelve a correr con
 * `state.ok` todavía en `true`.
 *
 * Llevaba ahí desde siempre y no se notaba: cerrar un modal ya cerrado no hace
 * nada. Se vio el día que ese mismo efecto empezó a lanzar el acuse y salían
 * dos avisos por un solo guardado.
 *
 * El guardián es el propio objeto de estado, no un booleano: `useActionState`
 * devuelve uno nuevo por cada acción completada, así que comparar identidades
 * distingue "el efecto se repitió" de "guardaron otra vez". Con un booleano,
 * guardar dos veces seguidas sin cerrar el formulario no avisaría la segunda.
 *
 * `alGuardar` sigue en las dependencias —no hay por qué mentirle al linter—:
 * que el efecto se repita ya no importa, porque el guardián lo corta.
 */
export function useAlGuardar(state: { ok: boolean }, alGuardar: () => void) {
  const atendido = useRef<object | null>(null);

  useEffect(() => {
    if (!state.ok || atendido.current === state) return;
    atendido.current = state;
    alGuardar();
  }, [state, alGuardar]);
}
