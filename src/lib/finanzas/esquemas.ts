import { z } from "zod";

/**
 * Las reglas de los formularios de finanzas, con el nombre del campo pegado.
 *
 * Las claves de cada esquema son **los `name` de los inputs**, no nombres
 * bonitos: así el mensaje viaja hasta el control que lo causó sin tabla de
 * equivalencias en medio (ver `campos` en `lib/validacion.ts`).
 *
 * Los esquemas validan valores YA parseados, no el `FormData` crudo. Es a
 * propósito: el parseo de Kipu —`centavos()` quitando comas, `entero()`
 * devolviendo `null` en vacío— ya estaba probado y no gana nada con
 * reescribirse; lo que faltaba eran los rangos y que el error supiera de dónde
 * salió.
 *
 * `null` significa "no lo capturaron" y casi siempre es válido: en Kipu la
 * mayoría de estos datos son informativos y se llenan cuando el banco los
 * dice, no antes.
 */

/** Un número opcional dentro de un rango, con el mensaje que verá el usuario. */
const rango = (min: number, max: number, mensaje: string) =>
  z
    .number()
    .nullable()
    .refine((v) => v === null || (v >= min && v <= max), mensaje);

/**
 * Alta de cuenta, tarjeta o crédito.
 *
 * Hasta hoy esta acción hacía `if (!name) return;` y se acababa ahí: sin
 * nombre no guardaba **y no decía nada**, mientras la pantalla cerraba el modal
 * igual. Quedaba como si hubiera funcionado.
 *
 * Los rangos son los mismos que en la edición del crédito: si algo se pudiera
 * capturar al crear y no al editar (o al revés), el dato quedaría en un estado
 * que la otra pantalla no acepta.
 */
export const esquemaCuentaNueva = z
  .object({
    name: z.string().min(1, "Ponle un nombre").max(60, "Máximo 60 caracteres"),
    account_mask: z
      .string()
      .nullable()
      .refine((v) => v === null || /^\d{1,4}$/.test(v), "Son los últimos 4 dígitos"),
    cut_day: rango(1, 31, "El día de corte va de 1 a 31"),
    due_day: rango(1, 31, "El día de pago va de 1 a 31"),
    interest_rate: rango(0, 200, "La tasa va de 0 a 200%"),
    interest_rate_cat: rango(0, 200, "El CAT va de 0 a 200%"),
    installments_total: rango(1, 600, "El plazo va de 1 a 600 meses"),
    installments_paid: rango(0, 600, "Los pagos hechos no pueden ser negativos"),
    saldo: z
      .number()
      .nullable()
      .refine((v) => v === null || v >= 0, "El saldo no puede ser negativo"),
  })
  .superRefine((v, ctx) => {
    if (
      v.installments_total != null &&
      v.installments_paid != null &&
      v.installments_paid > v.installments_total
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["installments_paid"],
        message: "No puedes llevar más pagos que el plazo",
      });
    }
  });

/**
 * Editar una cuenta. Los rangos son los del alta: si algo se pudiera capturar
 * al crear y no al editar (o al revés), el dato quedaría en un estado que la
 * otra pantalla no acepta.
 */
export const esquemaCuentaEditada = z.object({
  name: z.string().min(1, "Ponle un nombre").max(60, "Máximo 60 caracteres"),
  account_mask: z
    .string()
    .nullable()
    .refine((v) => v === null || /^\d{1,4}$/.test(v), "Son los últimos 4 dígitos"),
  cut_day: rango(1, 31, "El día de corte va de 1 a 31"),
  due_day: rango(1, 31, "El día de pago va de 1 a 31"),
});

/**
 * Alta y edición de un movimiento (ingreso o egreso).
 *
 * Es una función que devuelve el esquema, y no un esquema fijo, porque la mitad
 * de las reglas dependen de **cómo venga armado el formulario**: el deudor solo
 * se exige cuando hay que crear el por-cobrar, la cuenta solo cuando el ingreso
 * salda uno, y los meses solo si se eligió "a meses". Esas banderas no son
 * campos —no hay control que las pinte—, así que meterlas dentro del objeto las
 * dejaría a un `path` de distancia de convertirse en un error colgado de un
 * control que no existe.
 *
 * Lo que **no** está aquí son las reglas de negocio: "el cobro excede el
 * restante", "este por cobrar ya está cerrado" y "cuenta destino no encontrada"
 * salen de `aplicarCobro` y se quedan a nivel de formulario. Colgarlas de un
 * input diría que el campo está mal escrito, cuando el problema es el estado de
 * otra cosa.
 */
export const esquemaMovimiento = (contexto: {
  /** Va a crear el por-cobrar: hace falta saber quién debe. */
  creaPorCobrar: boolean;
  /** Ingreso que salda un por-cobrar: el dinero tuvo que entrar a algún lado. */
  saldaCobro: boolean;
  /** Se eligió "a meses". */
  aMeses: boolean;
}) =>
  z.object({
    name: z.string().min(1, "Ponle un concepto").max(60, "Máximo 60 caracteres"),
    amount: z.number().refine((v) => v > 0, "El monto debe ser mayor a 0"),
    event_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Escoge una fecha con día, mes y año"),
    account_id: z
      .string()
      .nullable()
      // Sin cuenta el movimiento normal sigue siendo válido —dinero que salió
      // sin anotar de dónde—, pero un cobro no: el dinero entró a algún lado y
      // sin eso no hay a qué sumarle.
      .refine((v) => !contexto.saldaCobro || !!v, "Dime a qué cuenta entró"),
    espejo_deudor: z
      .string()
      .refine((v) => !contexto.creaPorCobrar || v.length > 0, "Indica quién te debe"),
    installments_total: z
      .number()
      .nullable()
      .refine(
        (v) => !contexto.aMeses || (v != null && Number.isInteger(v) && v >= 2 && v <= 60),
        "Los meses van de 2 a 60"
      ),
  });

// `account_id` no va aquí: no hay control que lo pinte —viaja en un campo
// oculto— y la acción ya corta antes con "Crédito no identificado". Como campo
// del esquema, el mensaje se habría colgado de un control inexistente y no lo
// habría visto nadie.
export const esquemaDatosCredito = z
  .object({
    interest_rate: rango(0, 200, "La tasa va de 0 a 200%"),
    interest_rate_cat: rango(0, 200, "El CAT va de 0 a 200%"),
    installments_total: rango(1, 600, "El plazo va de 1 a 600 meses"),
    installments_paid: rango(0, 600, "Los pagos hechos no pueden ser negativos"),
    due_day: rango(1, 31, "El día de pago va de 1 a 31"),
    balance: z
      .number()
      .nullable()
      .refine((v) => v === null || v >= 0, "El saldo no puede ser negativo"),
  })
  // Regla entre dos campos: el mensaje se cuelga de `installments_paid`, que es
  // el que el usuario tiene que corregir. Sin `path` acabaría en la bolsa
  // general y otra vez habría que adivinar dónde.
  .superRefine((v, ctx) => {
    if (
      v.installments_total != null &&
      v.installments_paid != null &&
      v.installments_paid > v.installments_total
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["installments_paid"],
        message: "No puedes llevar más pagos que el plazo",
      });
    }
  });

/**
 * Objetivos del presupuesto.
 *
 * Función y no esquema fijo porque el tipo de objetivo cambia qué se exige:
 * pagar una deuda no lleva monto meta —la meta es llegar a cero— y reducir un
 * gasto no sirve de nada sin decir cuál.
 */
export const esquemaObjetivo = (contexto: { tipo: string }) =>
  z.object({
    name: z.string().min(1, "Ponle un nombre"),
    target: z
      .number()
      .refine(
        (v) => contexto.tipo === "pagar_deuda" || v > 0,
        "Pon a cuánto quieres llegar"
      ),
    category: z
      .string()
      .refine(
        (v) => contexto.tipo !== "reducir_gasto" || v.length > 0,
        "Elige qué gasto quieres reducir"
      ),
    target_date: z
      .string()
      .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Escoge una fecha con día, mes y año"),
  });

/** Una fila propia del presupuesto: alta y renombrado usan las mismas reglas. */
export const esquemaCategoria = z.object({
  label: z.string().min(1, "Escribe el nombre de la categoría"),
});

/** Subcategoría: una etiqueta dentro de una categoría. */
export const esquemaSubcategoria = z.object({
  label: z.string().min(1, "Escribe el nombre de la subcategoría"),
});

/* ---- Punto 5: lo que quedaba con los errores en bolsa ---- */

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Pagar una tarjeta o un crédito desde una cuenta de la que dispones. */
export const esquemaPago = z.object({
  target_id: z.string().min(1, "Elige qué vas a pagar"),
  source_id: z.string().min(1, "Elige de dónde sale"),
  amount: z.number().refine((v) => v > 0, "El monto debe ser mayor a 0"),
});

/**
 * Alta y edición de un por-cobrar.
 *
 * Los meses solo se exigen con el plan "a meses", así que va por función.
 */
export const esquemaPorCobrar = (contexto: { aMeses: boolean }) =>
  z.object({
    debtor_name: z.string().min(1, "¿Quién te debe?"),
    concept: z.string().min(1, "Ponle un concepto"),
    amount: z.number().refine((v) => v > 0, "El monto debe ser mayor a 0"),
    installments_total: z
      .number()
      .nullable()
      .refine(
        (v) => !contexto.aMeses || (v != null && Number.isInteger(v) && v >= 2 && v <= 60),
        "Los meses van de 2 a 60"
      ),
  });

/** Un cargo o un pago anotado directo en el estado de cuenta de la tarjeta. */
export const esquemaMovimientoTarjeta = z.object({
  amount: z.number().refine((v) => v > 0, "El monto debe ser mayor a 0"),
  txn_date: z.string().regex(ISO, "Escoge una fecha con día, mes y año"),
});

/**
 * Compra a meses sin intereses.
 *
 * El plazo tiene tope porque `monthly = centavos / plazo`: sin él, un plazo
 * enorme deja mensualidades de un centavo y el flujo proyecta décadas.
 */
export const esquemaMsi = (contexto: { editando: boolean }) =>
  z
    .object({
      plan_name: z.string().min(1, "Ponle un concepto"),
      amount: z.number().refine((v) => v > 0, "El monto debe ser mayor a 0"),
      installments_total: z
        .number()
        .refine((v) => Number.isInteger(v) && v >= 1 && v <= 120, "El plazo va de 1 a 120 meses"),
      installments_paid: z.number(),
    })
    .superRefine((v, ctx) => {
      if (!contexto.editando) return;
      // Cuelga de las pagadas, que es el número que el usuario mueve para
      // cuadrar: decírselo en el plazo le haría cambiar el dato bueno.
      if (v.installments_paid < 0 || v.installments_paid > v.installments_total) {
        ctx.addIssue({
          code: "custom",
          path: ["installments_paid"],
          message: "No puedes llevar más mensualidades que el plazo",
        });
      }
    });

/** Un gasto o ingreso que se repite cada mes (o cada quincena). */
export const esquemaRecurrente = (contexto: { quincenal: boolean }) =>
  z.object({
    name: z.string().min(1, "Ponle un nombre"),
    amount: z.number().refine((v) => v > 0, "El monto debe ser mayor a 0"),
    day_of_month: z
      .number()
      .nullable()
      .refine((v) => v != null && v >= 1 && v <= 31, "El día va de 1 a 31"),
    day_of_month_2: z
      .number()
      .nullable()
      .refine(
        (v) => !contexto.quincenal || (v != null && v >= 1 && v <= 31),
        "Con quincenal hacen falta los dos días"
      ),
  });

/** Un movimiento que todavía no pasa: se estima para que el flujo lo proyecte. */
export const esquemaPronostico = z.object({
  name: z.string().min(1, "Ponle un concepto"),
  amount: z.number().refine((v) => v > 0, "El monto debe ser mayor a 0"),
  event_date: z.string().regex(ISO, "Escoge una fecha con día, mes y año"),
});

/** Lo que de verdad acabó costando un pronóstico. */
export const esquemaPronosticoReal = z.object({
  amount: z.number().refine((v) => v > 0, "El monto real debe ser mayor a 0"),
});

/** Una fuente de ingreso recurrente (nómina, renta, honorarios). */
export const esquemaIngreso = z.object({
  name: z.string().min(1, "Ponle un nombre"),
});

/**
 * Traspaso entre cuentas propias.
 *
 * "Deben ser distintas" cuelga del destino y no del origen: mover dinero de
 * A a A no es un error del origen, es que falta decir a dónde va.
 */
export const esquemaTraspaso = z
  .object({
    from_account_id: z.string().min(1, "Elige de dónde sale"),
    to_account_id: z.string().min(1, "Elige a dónde entra"),
    amount: z.number().refine((v) => v > 0, "El monto debe ser mayor a 0"),
  })
  .superRefine((v, ctx) => {
    if (v.from_account_id && v.from_account_id === v.to_account_id) {
      ctx.addIssue({
        code: "custom",
        path: ["to_account_id"],
        message: "Tiene que ser una cuenta distinta a la de origen",
      });
    }
  });
