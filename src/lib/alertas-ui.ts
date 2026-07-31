// Helpers de alertas que usa el cliente. Sin BD: importar `alertas.ts` desde un
// componente de cliente arrastraría `db.ts` (y `next/headers`) al bundle.

/** El badge no crece sin fin: de 100 en adelante se muestra "99+". */
export function textoBadge(n: number): string {
  return n > 99 ? "99+" : String(n);
}

/**
 * Cuántas reglas están encendidas, para el botón de Alertas: si hay al menos
 * una, la campana se pinta en ámbar y el `title` dice cuántas. El color solo no
 * informa —hay quien no lo distingue—, así que siempre va acompañado del texto.
 */
export function resumenReglas(reglas: Array<{ activa: boolean }>): {
  activas: number;
  titulo: string;
} {
  const activas = reglas.filter((r) => r.activa).length;
  return {
    activas,
    titulo: activas === 1 ? "1 alerta activa" : `${activas} alertas activas`,
  };
}
