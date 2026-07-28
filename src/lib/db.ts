import { Pool, type QueryResultRow } from "pg";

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
