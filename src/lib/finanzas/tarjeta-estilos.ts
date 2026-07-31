// Estilos de las tarjetas (débito y crédito). Puro: sin BD, para poder usarse
// desde el servidor y desde los componentes de cliente.

export type EstiloTarjeta = { a: string; b: string };

/**
 * Los cinco de fábrica. Van en tonos claros a propósito: el contenido de la
 * tarjeta se pinta en oscuro encima, como el plástico real, y así se lee igual
 * en tema claro y en oscuro.
 */
export const ESTILOS: Array<{ key: string; label: string } & EstiloTarjeta> = [
  { key: "azul", label: "Azul", a: "#e0f2fe", b: "#7fc4f5" },
  { key: "verde", label: "Verde", a: "#dcfce7", b: "#7fd6a4" },
  { key: "plateado", label: "Plateado", a: "#f8fafc", b: "#c3ccd8" },
  { key: "dorado", label: "Dorado", a: "#fef6da", b: "#e8c877" },
  { key: "acero", label: "Acero", a: "#eef2f7", b: "#aebbcb" },
];

export const ES_HEX_TARJETA = /^#[0-9a-fA-F]{6}$/;

/** Degradado por defecto según el tipo, cuando el usuario no ha elegido. */
export function estiloPorDefecto(kind: string): EstiloTarjeta {
  if (kind === "credit_card") return ESTILOS[0]; // azul
  if (kind === "cash") return ESTILOS[1]; // verde
  if (kind === "investment") return ESTILOS[3]; // dorado
  return ESTILOS[2]; // plateado para débito y el resto
}

/** Luminancia relativa (WCAG). Sirve para saber si un tono es oscuro. */
export function luminancia(hex: string): number {
  const v = hex.replace("#", "");
  const canal = (i: number) => {
    const c = parseInt(v.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * canal(0) + 0.7152 * canal(2) + 0.0722 * canal(4);
}

// Debajo de esto el texto oscuro de la tarjeta deja de leerse.
const MIN_LUMINANCIA = 0.45;

export function esOscuro(hex: string): boolean {
  return !ES_HEX_TARJETA.test(hex) || luminancia(hex) < MIN_LUMINANCIA;
}

/**
 * Sube un tono oscuro hacia el claro mezclándolo con blanco, en vez de
 * rechazarlo: el usuario eligió ese color, lo que no se puede es que la tarjeta
 * quede ilegible.
 */
export function aclarar(hex: string): string {
  if (!ES_HEX_TARJETA.test(hex)) return "#e5e7eb";
  let v = hex;
  // Cada vuelta acerca el color a blanco un 25%.
  for (let i = 0; i < 8 && luminancia(v) < MIN_LUMINANCIA; i++) {
    const n = v.replace("#", "");
    const mezcla = (j: number) => {
      const c = parseInt(n.slice(j, j + 2), 16);
      return Math.round(c + (255 - c) * 0.25)
        .toString(16)
        .padStart(2, "0");
    };
    v = `#${mezcla(0)}${mezcla(2)}${mezcla(4)}`;
  }
  return v;
}

/** Deja el par listo para pintar: valida, aclara lo oscuro y cae al default. */
export function resolverEstilo(
  kind: string,
  a: string | null,
  b: string | null
): EstiloTarjeta {
  if (a && b && ES_HEX_TARJETA.test(a) && ES_HEX_TARJETA.test(b)) {
    return { a: aclarar(a), b: aclarar(b) };
  }
  return estiloPorDefecto(kind);
}

/** El CSS del degradado, en diagonal como el plástico. */
export function fondoTarjeta(e: EstiloTarjeta): string {
  return `linear-gradient(135deg, ${e.a} 0%, ${e.b} 100%)`;
}

/**
 * Las capas de reflejo que van encima del degradado.
 *
 * El lavado diagonal lo llevan las dos; la línea fina —filo claro con un punto
 * oscuro justo detrás— es lo que se lee como metal. Vive aquí y no en el
 * componente para que la vista previa del selector de color enseñe exactamente
 * lo mismo que la tarjeta.
 */
export function reflejoTarjeta(metalico: boolean): string {
  const lavado =
    "linear-gradient(115deg, rgba(255,255,255,.30) 0%, rgba(255,255,255,.08) 28%, rgba(255,255,255,0) 48%, rgba(255,255,255,0) 62%, rgba(255,255,255,.16) 100%)";
  const linea =
    "linear-gradient(115deg, rgba(255,255,255,0) 30%, rgba(255,255,255,.55) 37%, rgba(255,255,255,.62) 39%, rgba(255,255,255,0) 46%, rgba(15,23,42,.05) 52%, rgba(255,255,255,0) 62%)";
  return metalico ? `${linea},${lavado}` : lavado;
}

/**
 * El número como se ve en el plástico: `**** 4732` si están capturados los
 * últimos cuatro dígitos, y `**** ****` cuando no. Nada de un número inventado
 * de 16 posiciones: solo se enseña lo que de verdad se sabe.
 */
export function numeroTarjeta(mask: string | null): string {
  return mask ? `**** ${mask}` : "**** ****";
}
