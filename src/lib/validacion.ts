import type { z } from "zod";

/**
 * Validación de formularios en el servidor, con el error pegado a su campo.
 *
 * Kipu ya validaba, pero a mano y devolviendo `errors: string[]` en bolsa: la
 * pantalla pintaba la lista completa al pie y el usuario tenía que adivinar
 * cuál de los doce campos era.
 *
 * **Esta es la validación que manda.** Lo del navegador —`maxLength`,
 * `CampoNumero`, `required`— es comodidad de captura y se puede saltar
 * cualquiera; sirve para no dejar teclear una `e` en un plazo, no para
 * garantizar nada.
 */
export type EstadoForm = {
  ok: boolean;
  errors: string[];
  /** Mensaje por campo, para pintarlo junto al control que lo causó. */
  campos?: Record<string, string>;
  /**
   * Lo que se acababa de teclear, devuelto tal cual.
   *
   * React 19 **resetea el formulario** cuando la acción termina, también si
   * terminó en error: sin esto te señala el campo malo y de paso te borra todo
   * lo que habías escrito. Se devuelve para volver a sembrarlo.
   */
  valores?: Record<string, string>;
  /** Sube en cada intento fallido. La pantalla lo usa de `key` para que los
   *  `defaultValue` vuelvan a aplicarse con los valores devueltos. */
  intento?: number;
};

/**
 * Arma el estado de un fallo de validación: mensaje por campo, lo tecleado de
 * vuelta y el contador de intento.
 *
 * Va en un solo sitio porque las tres cosas se olvidan por separado —y cada una
 * se nota tarde—: sin `campos` el error queda en bolsa, sin `valores` se
 * borra lo escrito, y sin `intento` los valores devueltos no se llegan a
 * pintar porque `defaultValue` solo aplica al montar.
 */
export function fallo(
  error: z.ZodError,
  fd: FormData,
  prev?: { intento?: number }
): EstadoForm {
  const campos: Record<string, string> = {};
  for (const problema of error.issues) {
    const campo = problema.path[0];
    // El primer mensaje por campo y no el último: si un campo falla dos
    // reglas, la primera es la más específica y la que ayuda a corregir.
    if (typeof campo === "string" && !campos[campo]) campos[campo] = problema.message;
  }

  const valores: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") valores[k] = v;

  return {
    ok: false,
    // La bolsa se queda **solo con lo que no es de ningún campo**. Repetir aquí
    // lo que ya está pegado a su control da el mismo mensaje dos veces en la
    // misma pantalla, y el de abajo —sin nada al lado— parece uno distinto.
    //
    // El precio es que un formulario que no pinte `campos` se traga el error en
    // silencio. Por eso van juntos: migrar una acción a esquema **es** también
    // pintar el `error` de cada campo que el esquema puede señalar.
    errors: error.issues
      .filter((p) => typeof p.path[0] !== "string")
      .map((p) => p.message),
    campos,
    valores,
    intento: (prev?.intento ?? 0) + 1,
  };
}

/**
 * Todos los mensajes de un fallo, en una sola línea.
 *
 * Para quien llama a la acción **a mano** —sin `useActionState`— y no tiene
 * dónde pintar un error por campo: un renglón que se edita al vuelo, un
 * desplegable que crea una categoría. Como `errors` ya solo trae lo que no es
 * de ningún campo, ahí `res.errors.join()` se quedaba vacío y el fallo pasaba
 * por silencio: el control no hacía nada y nadie decía por qué.
 */
export function mensajesDe(estado: EstadoForm): string {
  return [...estado.errors, ...Object.values(estado.campos ?? {})].join("; ");
}

/**
 * Corre un esquema contra lo que ya se parseó del formulario.
 *
 * Se valida sobre valores parseados y no sobre el `FormData` crudo a propósito:
 * el parseo de Kipu —`centavos()` quitando comas, `entero()` devolviendo `null`
 * en vacío— ya estaba probado y no gana nada reescrito en zod. Lo que faltaba
 * eran los rangos y que el error supiera de dónde salió.
 */
export function revisar<T>(
  esquema: z.ZodType<T>,
  datos: unknown,
  fd: FormData,
  prev?: { intento?: number }
): { ok: true; datos: T } | ({ ok: false } & EstadoForm) {
  const res = esquema.safeParse(datos);
  if (res.success) return { ok: true, datos: res.data };
  return { ...fallo(res.error, fd, prev), ok: false };
}
