// Tipos de cambio vía Frankfurter (frankfurter.dev), abierto y gratis. Caché en
// memoria (1h) y fallback silencioso si no hay red: en ese caso se usa el tipo
// de cambio manual de la cuenta.
type Cache = { rates: Record<string, number>; ts: number };
const cache = new Map<string, Cache>();
const TTL = 60 * 60 * 1000;

async function ratesFromBase(base: string): Promise<Record<string, number>> {
  const now = Date.now();
  const hit = cache.get(base);
  if (hit && now - hit.ts < TTL) return hit.rates;
  try {
    const res = await fetch(
      `https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(base)}`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (res.ok) {
      const data = (await res.json()) as { rates?: Record<string, number> };
      const rates = data.rates ?? {};
      cache.set(base, { rates, ts: now });
      return rates;
    }
  } catch {
    // sin red / timeout → se devuelve lo último en caché o vacío
  }
  return hit?.rates ?? {};
}

/**
 * Devuelve un mapa `divisa -> (unidades de `base` por 1 de esa divisa)`, para
 * convertir saldos nativos a la moneda base. Incluye `base -> 1`. Las divisas
 * que Frankfurter no cubra (p.ej. cripto) quedan fuera; el llamador usa el tipo
 * de cambio manual de la cuenta como respaldo.
 */
export async function getToBaseRates(base: string): Promise<Record<string, number>> {
  const perBase = await ratesFromBase(base); // divisa por 1 base
  const toBase: Record<string, number> = { [base]: 1 };
  for (const [cur, v] of Object.entries(perBase)) {
    if (v > 0) toBase[cur] = 1 / v;
  }
  return toBase;
}
