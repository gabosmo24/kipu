// Cómo se PINTAN las fechas. Nada de esto toca cómo se guardan: en la base y
// en el código siguen siendo ISO (`YYYY-MM-DD`), que es lo que ordena bien y lo
// que entienden los `<input type="date">`. Esto es solo la traducción a lo que
// se lee en pantalla.
//
// Regla única: **día, mes, año, en ese orden**. Puede acortarse (sin año, con
// el mes en letra), pero el orden no cambia nunca: leer "07-03" como 7 de marzo
// cuando era 3 de julio es el tipo de error que no se nota hasta que ya costó.

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Toma los primeros 10 caracteres: sirve igual con `Date`, ISO o timestamp. */
function partes(v: string | Date | null | undefined): [string, string, string] | null {
  if (!v) return null;
  const iso = v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);
  const [a, m, d] = iso.split("-");
  if (!a || !m || !d) return null;
  return [d, m, a];
}

/** `31-07-2026`. El formato completo. */
export function fechaMx(v: string | Date | null | undefined): string {
  const p = partes(v);
  return p ? `${p[0]}-${p[1]}-${p[2]}` : "";
}

/** `31-07`. Para listas donde el año se sobreentiende. */
export function fechaMxCorta(v: string | Date | null | undefined): string {
  const p = partes(v);
  return p ? `${p[0]}-${p[1]}` : "";
}

/** `31 jul`. Cuando hay espacio y se quiere leer de un vistazo. */
export function fechaMxLetra(v: string | Date | null | undefined): string {
  const p = partes(v);
  return p ? `${Number(p[0])} ${MESES[Number(p[1]) - 1] ?? ""}`.trim() : "";
}

/**
 * `31 jul 26`. Como `fechaMxLetra` pero con el año en dos dígitos.
 *
 * Para listas de renglones que pueden ser de años distintos —los abonos de una
 * deuda larga, por ejemplo— donde confundir dos y creerlos del mismo año
 * cambiaría la cuenta. Cabe en una columna estrecha, que es lo que
 * `31-07-2026` no hacía: se partía en dos renglones.
 */
export function fechaMxLetraAno(v: string | Date | null | undefined): string {
  const p = partes(v);
  return p ? `${Number(p[0])} ${MESES[Number(p[1]) - 1] ?? ""} ${p[2].slice(2)}`.trim() : "";
}
