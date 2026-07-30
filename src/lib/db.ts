import { Pool, types, type QueryResultRow } from "pg";
import { getCurrentUserId } from "@/lib/session";
import { usuarioForzado } from "@/lib/usuario-actual";

// --- Parsers de tipo (importante para la lógica de finanzas portada de hermes) ---
// pg por defecto convierte DATE -> Date JS y BIGINT -> string. La lógica de
// dominio trata las fechas como strings ISO 'YYYY-MM-DD' y los montos como
// números. Ajustamos ambos para que el código portado funcione sin cambios.
types.setTypeParser(1082, (v) => v); // date  -> string 'YYYY-MM-DD' tal cual
types.setTypeParser(20, (v) => (v === null ? null : Number(v))); // int8 -> number
// (centavos: un número JS aguanta hasta 2^53 ≈ 9e13 pesos, de sobra)

// Pool único reutilizado entre hot-reloads de dev (Next recarga módulos).
const globalForPg = globalThis as unknown as { pool?: Pool };

function getPool(): Pool {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      "Falta DATABASE_URL. Copia .env.example a .env.local y pon tu conexión de Postgres."
    );
  }
  if (!globalForPg.pool) {
    globalForPg.pool = new Pool({ connectionString: process.env.DATABASE_URL });
  }
  return globalForPg.pool;
}

// Fija el contexto de usuario para Row-Level Security. Todas las tablas de datos
// tienen una policy `usuario_id = current_setting('app.usuario_id')`, así que
// cada query queda acotada al usuario en sesión SIN reescribir los WHERE.
// Si no hay sesión, se pone '' → no coincide con ninguna fila (aísla por defecto).
async function setUserContext(
  q: (text: string, params?: unknown[]) => Promise<unknown>
): Promise<void> {
  // El cron corre sin cookie y fija el usuario con `comoUsuario()`; en una
  // petición normal no hay nada forzado y manda la sesión.
  const uid = usuarioForzado() ?? (await getCurrentUserId());
  await q("SELECT set_config('app.usuario_id', $1, false)", [uid ?? ""]);
}

// Helper tipado para queries. Siempre parametrizado (nunca concatenar SQL).
export async function query<T extends QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<T[]> {
  const client = await getPool().connect();
  try {
    await setUserContext((t, p) => client.query(t, p));
    const result = await client.query<T>(text, params);
    return result.rows;
  } finally {
    client.release();
  }
}

// Transacción atómica: corre varias sentencias en un solo cliente (BEGIN/COMMIT).
// Se usa donde una operación debe ser todo-o-nada (ej. un pago que mueve saldos).
export type TxQuery = <T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
) => Promise<T[]>;

export async function withTx<R>(fn: (q: TxQuery) => Promise<R>): Promise<R> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await setUserContext((t, p) => client.query(t, p));
    const q: TxQuery = async (text, params) => {
      const r = await client.query(text, params);
      return r.rows;
    };
    const result = await fn(q);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

// Ejecuta queries SIN contexto de usuario (para setup/scripts internos). No usar
// en código de request.
export async function queryUnscoped<T extends QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<T[]> {
  const result = await getPool().query<T>(text, params);
  return result.rows;
}
