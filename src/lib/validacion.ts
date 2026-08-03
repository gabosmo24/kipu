import type { z } from "zod";

/**
 * Validación de formularios en el servidor, con el error pegado a su campo.
 *
 * Kipu ya validaba, pero a mano y devolviendo `errors: string[]` en bolsa: la
 * pantalla pintaba la lista completa al pie y el usuario tenía que adivinar
 * cuál de los doce campos era. Peor con los controles nativos, que dejan
 * escribir cosas que la base rechaza —una tasa de 5000%, un plazo de 0 meses—
 * y ahí el aviso llegaba sin decir dónde.
 *
 * `campos` es el añadido: un mensaje por nombre de campo, que `Campo` engancha
 * al control con `aria-describedby` y `aria-invalid`. `errors` se queda para
 * no romper las pantallas que ya lo pintan, y lleva lo mismo en lista.
 *
 * **Esta es la validación que manda.** Lo del navegador —`maxLength`,
 * `CampoNumero`, `required`— es comodidad de captura y se puede saltar
 * cualquiera; sirve para no dejar teclear una `e` en un plazo, no para
 * garantizar nada.
 */
export type EstadoValidado<T = unknown> = {
  ok: boolean;
  errors: string[];
  /** Mensaje por campo, para pintarlo junto al control que lo causó. */
  campos?: Record<string, string>;
  datos?: T;
};

/**
 * Corre un esquema contra un `FormData`.
 *
 * Los `FormData` llegan siempre como texto: un campo vacío es `""`, no
 * `undefined`, así que los esquemas usan `z.coerce` y tratan `""` como
 * ausente. Eso vive en los propios esquemas y no aquí, porque cada campo
 * decide si estar vacío es válido.
 */
export function validar<T>(
  esquema: z.ZodType<T>,
  fd: FormData
): { ok: true; datos: T } | { ok: false; errors: string[]; campos: Record<string, string> } {
  const crudo = Object.fromEntries(fd.entries());
  const res = esquema.safeParse(crudo);
  if (res.success) return { ok: true, datos: res.data };

  const campos: Record<string, string> = {};
  const errors: string[] = [];
  for (const problema of res.error.issues) {
    const campo = problema.path[0];
    // El primer mensaje por campo y no el último: si un campo falla dos
    // reglas, la primera es la más específica y la que ayuda a corregir.
    if (typeof campo === "string" && !campos[campo]) campos[campo] = problema.message;
    errors.push(problema.message);
  }
  return { ok: false, errors, campos };
}
