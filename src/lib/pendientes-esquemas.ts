import { z } from "zod";

/**
 * Las reglas de los formularios de pendientes y proyectos, con el nombre del
 * campo pegado. Las claves son **los `name` de los inputs** (ver `campos` en
 * `lib/validacion.ts`).
 */

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^\d{2}:\d{2}$/;

/**
 * Alta y edición de un pendiente.
 *
 * El monto solo se exige cuando está marcado "Es un pago". Hasta hoy, marcarlo
 * y dejar el monto en blanco **guardaba el pendiente sin monto y sin decir
 * nada**: se veía marcado como pago y al completarlo no había cifra que
 * registrar en finanzas.
 */
export const esquemaTarea = (contexto: { esPago: boolean }) =>
  z.object({
    titulo: z.string().min(1, "Ponle un título"),
    fecha_limite: z
      .string()
      .refine((v) => v === "" || ISO.test(v), "Escoge una fecha con día, mes y año"),
    monto: z
      .number()
      .nullable()
      .refine((v) => !contexto.esPago || (v != null && v > 0), "Pon cuánto vas a pagar"),
  });

/** Un rato apartado en la agenda para trabajar un pendiente. */
export const esquemaBloque = z
  .object({
    fecha: z.string().regex(ISO, "Escoge un día"),
    hora_inicio: z.string().regex(HORA, "Escribe la hora como 09:00"),
    hora_fin: z.string().regex(HORA, "Escribe la hora como 10:00"),
  })
  // El mensaje cuelga del final y no del principio: es el que el usuario tiene
  // que mover. Decírselo en el de arranque le haría cambiar el dato que estaba
  // bien.
  .superRefine((v, ctx) => {
    if (HORA.test(v.hora_inicio) && HORA.test(v.hora_fin) && v.hora_fin <= v.hora_inicio) {
      ctx.addIssue({
        code: "custom",
        path: ["hora_fin"],
        message: "Tiene que ir después de la hora de inicio",
      });
    }
  });

export const esquemaProyecto = z.object({
  nombre: z.string().min(1, "Ponle un nombre"),
  fecha_objetivo: z
    .string()
    .refine((v) => v === "" || ISO.test(v), "Escoge una fecha con día, mes y año"),
});

/** Registrar el pago de un pendiente en finanzas. */
export const esquemaPagoTarea = z.object({
  account_id: z.string().min(1, "Elige la cuenta o tarjeta"),
  monto: z.number().refine((v) => v > 0, "El monto debe ser mayor a 0"),
  fecha: z.string().regex(ISO, "Escoge una fecha con día, mes y año"),
});
