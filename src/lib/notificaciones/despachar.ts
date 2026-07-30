import { query } from "@/lib/db";
import { CANALES, canalPorClave, type AlertaParaEnviar, type ClaveCanal } from "./canales";

export type ResumenDespacho = {
  alertas: number;
  enviados: number;
  omitidos: number;
  fallidos: number;
};

/** Canales que el usuario tiene prendidos, con su destino. */
async function canalesDelUsuario(): Promise<Map<ClaveCanal, string | null>> {
  const filas = await query<{ canal: string; destino: string | null }>(
    `SELECT canal, destino FROM usuario_canales WHERE activo`
  );
  const mapa = new Map<ClaveCanal, string | null>(
    filas.map((f) => [f.canal as ClaveCanal, f.destino])
  );
  // Dentro de Kipu siempre: es el historial, no se configura ni se apaga.
  mapa.set("app", null);
  return mapa;
}

/**
 * Manda por cada canal prendido lo que todavía no se ha mandado.
 *
 * El "todavía no" sale de `alerta_envios`: hay una fila por (alerta, canal) con
 * índice único, así que aunque el cron corra de más nada se duplica. Las que
 * quedan en `omitido` no se reintentan; las `fallido` sí, en la siguiente
 * vuelta, porque un correo que truena hoy puede salir mañana.
 *
 * Debe llamarse dentro de `comoUsuario()` (o de una petición con sesión).
 */
export async function despacharPendientes(limite = 100): Promise<ResumenDespacho> {
  const canales = await canalesDelUsuario();
  const resumen: ResumenDespacho = { alertas: 0, enviados: 0, omitidos: 0, fallidos: 0 };
  if (canales.size === 0) return resumen;

  // Alertas sin leer y recientes que le falte salir por algún canal prendido.
  const pendientes = await query<AlertaParaEnviar>(
    `SELECT a.id, a.tipo, a.titulo, a.detalle, a.url, a.push
       FROM alertas a
      WHERE a.leida_en IS NULL
        AND a.ocurre_en > now() - interval '2 days'
        AND EXISTS (
          SELECT 1 FROM unnest($1::text[]) canal
           WHERE NOT EXISTS (
             SELECT 1 FROM alerta_envios e
              WHERE e.alerta_id = a.id AND e.canal = canal
                AND e.estado IN ('enviado','omitido'))
        )
      ORDER BY a.ocurre_en DESC
      LIMIT $2`,
    [[...canales.keys()], limite]
  );
  resumen.alertas = pendientes.length;

  for (const alerta of pendientes) {
    for (const [clave, destino] of canales) {
      const canal = canalPorClave(clave);
      if (!canal) continue;

      // Fuera de Kipu solo sale lo que la regla pidió que saliera.
      if (clave !== "app" && !alerta.push) {
        await registrar(alerta.id, clave, "omitido", "la alerta no pidió salir de Kipu");
        resumen.omitidos++;
        continue;
      }
      if (!canal.configurado()) {
        await registrar(alerta.id, clave, "omitido", `${canal.label}: sin configurar`);
        resumen.omitidos++;
        continue;
      }

      let r;
      try {
        r = await canal.enviar(alerta, destino);
      } catch (e) {
        r = {
          estado: "fallido" as const,
          motivo: e instanceof Error ? e.message : "error al enviar",
        };
      }
      await registrar(alerta.id, clave, r.estado, "motivo" in r ? r.motivo : null);
      if (r.estado === "enviado") resumen.enviados++;
      else if (r.estado === "omitido") resumen.omitidos++;
      else resumen.fallidos++;
    }
  }

  return resumen;
}

/** Deja constancia del intento. Si ya había fila, se actualiza el intento. */
async function registrar(
  alertaId: number,
  canal: string,
  estado: string,
  motivo: string | null
) {
  await query(
    `INSERT INTO alerta_envios (alerta_id, canal, estado, intentos, motivo, enviado_en)
     VALUES ($1,$2,$3,1,$4, CASE WHEN $3 = 'enviado' THEN now() END)
     ON CONFLICT (alerta_id, canal) DO UPDATE
       SET estado = EXCLUDED.estado,
           intentos = alerta_envios.intentos + 1,
           motivo = EXCLUDED.motivo,
           enviado_en = COALESCE(alerta_envios.enviado_en, EXCLUDED.enviado_en)`,
    [alertaId, canal, estado, motivo]
  );
}

/** Para la pantalla de perfil: qué canales hay y cómo está cada uno. */
export async function estadoDeCanales() {
  const filas = await query<{ canal: string; destino: string | null; activo: boolean }>(
    `SELECT canal, destino, activo FROM usuario_canales`
  );
  const porClave = new Map(filas.map((f) => [f.canal, f]));
  return CANALES.map((c) => ({
    clave: c.clave,
    label: c.label,
    pideDestino: c.pideDestino,
    configurado: c.configurado(),
    activo: c.clave === "app" ? true : (porClave.get(c.clave)?.activo ?? false),
    destino: porClave.get(c.clave)?.destino ?? null,
  }));
}
