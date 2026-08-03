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

export const esquemaDatosCredito = z
  .object({
    account_id: z.string().min(1, "Crédito no identificado"),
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
