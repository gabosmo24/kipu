import { z } from "zod";

/**
 * Las reglas del formulario de la agenda, con el nombre del campo pegado.
 *
 * Las claves son **los `name` de los inputs**, no nombres bonitos: así el
 * mensaje viaja hasta el control que lo causó sin tabla de equivalencias en
 * medio (ver `campos` en `lib/validacion.ts`).
 *
 * Es una función y no un esquema fijo porque la mitad de las reglas dependen de
 * cómo venga armado el formulario: los días solo se exigen si repite semanal,
 * la fecha de fin solo se compara si hay repetición, y las horas ni existen si
 * es de todo el día. Esas banderas no son campos —no hay control que las
 * pinte—, así que entran por parámetro en vez de como claves del objeto, donde
 * estarían a un `path` de acabar colgadas de un control inexistente.
 */

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^\d{2}:\d{2}$/;

export const esquemaAgenda = (contexto: {
  /** De todo el día: no hay horas que revisar. */
  todoElDia: boolean;
  /** Repite de alguna forma: la fecha de fin y el "cada" entran en juego. */
  repite: boolean;
  /** Repite por días de la semana: hay que elegir al menos uno. */
  esSemanal: boolean;
}) =>
  z
    .object({
      titulo: z.string().min(1, "Ponle un título"),
      fecha: z.string().regex(ISO, "Escoge una fecha con día, mes y año"),
      // Vacío es válido —un evento puede no tener hora—; lo que no vale es una
      // hora a medio escribir.
      hora: z
        .string()
        .refine((v) => v === "" || HORA.test(v), "Escribe la hora como 14:30"),
      hora_fin: z
        .string()
        .refine((v) => v === "" || HORA.test(v), "Escribe la hora como 14:30"),
      repetir_cada: z
        .number()
        .nullable()
        // El rango es el mismo que el `CHECK` de la tabla. Antes se recortaba en
        // silencio: escribir 200 guardaba 99 sin decir nada.
        .refine(
          (v) => !contexto.repite || (v != null && Number.isInteger(v) && v >= 1 && v <= 99),
          "Va de 1 a 99"
        ),
      repetir_dias: z
        .array(z.number())
        .refine(
          (v) => !contexto.esSemanal || v.length > 0,
          "Elige al menos un día de la semana"
        ),
      repetir_hasta: z.string(),
    })
    .superRefine((v, ctx) => {
      // Dos reglas entre campos. Las dos cuelgan del campo que el usuario tiene
      // que mover —el final, no el principio—: decírselo en el de arranque le
      // haría cambiar el dato que sí estaba bien.
      if (!contexto.todoElDia && v.hora && v.hora_fin && v.hora_fin < v.hora) {
        ctx.addIssue({
          code: "custom",
          path: ["hora_fin"],
          message: "Tiene que ir después de la hora de inicio",
        });
      }
      if (contexto.repite && ISO.test(v.repetir_hasta) && v.repetir_hasta < v.fecha) {
        ctx.addIssue({
          code: "custom",
          path: ["repetir_hasta"],
          message: "La repetición no puede terminar antes de empezar",
        });
      }
    });
