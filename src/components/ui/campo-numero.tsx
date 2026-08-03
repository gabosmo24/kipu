"use client";

/**
 * Un campo numérico que de verdad solo acepta números.
 *
 * `type="number"` no sirve para esto y es un defecto conocido del HTML, no de
 * quien lo usa: **acepta `e`, `E`, `+` y `-` al teclear** —porque el estándar
 * admite notación científica y signo— y encima, cuando lo que hay dentro no es
 * un número válido, el navegador devuelve cadena vacía al leer `.value`. O sea
 * que el dato no solo entra mal: se pierde en silencio.
 *
 * Ninguna librería de validación arregla eso, porque el carácter ya entró al
 * campo; se arregla no dejándolo entrar. Aquí se bloquea en `beforeinput`, que
 * corre **antes** de que el valor cambie: no hay que reescribir el contenido
 * después ni pelearse con el estado de React, así que funciona igual con
 * campos controlados y sin controlar.
 *
 * `inputMode` es el otro motivo: en el teléfono saca el teclado numérico en vez
 * del completo. `type="number"` lo hacía; al cambiar a `text` hay que pedirlo.
 *
 * Pegar sigue permitido a propósito: quien copia una tasa de su estado de
 * cuenta no debería pelearse con el campo. Lo que se pegue mal lo caza la
 * validación del servidor, que es la que manda.
 */
export default function CampoNumero({
  decimales = 0,
  miles = false,
  negativo = false,
  className,
  ...resto
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "inputMode"> & {
  /** Cuántos decimales admite. 0 = entero (meses, plazos, últimos dígitos). */
  decimales?: number;
  /**
   * El campo se muestra con separador de miles (`1,234.56`). La coma se deja
   * pasar: si se bloqueara, el propio formateo del campo quedaría atrapado —el
   * usuario no podría reescribir encima de lo que la app acaba de poner—.
   */
  miles?: boolean;
  /** Admite un menos al principio. Para saldos, que pueden ir en rojo. */
  negativo?: boolean;
}) {
  return (
    <input
      type="text"
      inputMode={decimales > 0 ? "decimal" : "numeric"}
      onBeforeInput={(e) => {
        // Solo se filtra lo que se teclea carácter a carácter; `data` viene
        // vacío al borrar o al pegar, y ahí no hay nada que bloquear.
        const escrito = (e.nativeEvent as InputEvent).data;
        if (!escrito) return;
        const soloDigitos = /^\d+$/.test(escrito);
        if (soloDigitos) return;
        // El punto pasa una vez, y solo si se admiten decimales.
        const yaTienePunto = e.currentTarget.value.includes(".");
        if (decimales > 0 && escrito === "." && !yaTienePunto) return;
        if (miles && escrito === ",") return;
        // El menos, solo al principio y una vez.
        if (negativo && escrito === "-" && e.currentTarget.selectionStart === 0
            && !e.currentTarget.value.includes("-")) return;
        e.preventDefault();
      }}
      className={className}
      {...resto}
    />
  );
}
