/**
 * Lo que llega por la URL, saneado antes de tocar la base.
 *
 * Un `?proyecto=abc` acababa en `WHERE proyecto_id = $1` contra una columna
 * `uuid`, y Postgres no falla suave: tira
 * `invalid input syntax for type uuid` y la pantalla completa responde 500.
 * No hace falta mala intención —basta con recortar mal un enlace pegado, o que
 * un id quede viejo tras borrar un proyecto— para tumbar la página.
 *
 * La regla es la misma en todos: **un parámetro que no se entiende se ignora**,
 * no rompe. Un filtro ilegible se comporta como si no lo hubieras puesto, que
 * es lo que uno espera de un filtro; devolver 404 sería castigar al usuario por
 * un enlace mal copiado.
 *
 * Estos parámetros van **parametrizados** en la consulta (`query(text, params)`),
 * así que aquí no hay riesgo de inyección: lo que se evita es el 500.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un id de la URL, o nada si no tiene forma de uuid. */
export function uuidDeUrl(valor?: string): string | undefined {
  const v = valor?.trim();
  return v && UUID.test(v) ? v : undefined;
}

// El mes exige 01-12 y no solo dos dígitos: un `2026-99` pasa el formato pero
// revienta igual al armarse la fecha `${mes}-01`.
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Un mes `YYYY-MM` de la URL; si no se entiende, el que se le pase de respaldo. */
export function mesDeUrl(valor: string | undefined, porDefecto: string): string {
  const v = valor?.trim();
  return v && MES.test(v) ? v : porDefecto;
}
