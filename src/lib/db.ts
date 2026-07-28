import { Pool, types, type QueryResultRow } from "pg";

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

// Helper tipado para queries. Siempre parametrizado (nunca concatenar SQL).
export async function query<T extends QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<T[]> {
  const result = await getPool().query<T>(text, params);
  return result.rows;
}

// Transacción atómica: corre varias sentencias en un solo cliente (BEGIN/COMMIT).
// Se usa donde una operación debe ser todo-o-nada (ej. un pago que mueve saldos).
export async function withTx<T>(
  fn: (q: (text: string, params?: unknown[]) => Promise<void>) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const q = async (text: string, params?: unknown[]) => {
      await client.query(text, params);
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
