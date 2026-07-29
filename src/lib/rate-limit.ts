// Limitador de intentos en memoria (ventana deslizante). Suficiente para una
// instancia; si algún día se escala a varias, mover a Postgres/Redis.
const buckets = new Map<string, number[]>();

/** ¿La clave superó `max` intentos en `windowMs`? Registra el intento actual. */
export function demasiadosIntentos(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const arr = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  arr.push(now);
  buckets.set(key, arr);
  return arr.length > max;
}

export function limpiarIntentos(key: string): void {
  buckets.delete(key);
}
