// Helpers de alertas que usa el cliente. Sin BD: importar `alertas.ts` desde un
// componente de cliente arrastraría `db.ts` (y `next/headers`) al bundle.

/** El badge no crece sin fin: de 100 en adelante se muestra "99+". */
export function textoBadge(n: number): string {
  return n > 99 ? "99+" : String(n);
}
