// Setup de la BD sin depender de psql (que no está en WSL).
// Usa el driver pg: crea la base "kipu" si no existe y corre sql/schema.sql.
//
//   node scripts/db-setup.mjs
//
// Lee DATABASE_URL de .env.local.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

// Carga mínima de .env.local (sin dependencias).
function loadEnv() {
  try {
    const raw = readFileSync(join(root, ".env.local"), "utf8");
    for (const line of raw.split("\n")) {
      const m = line.match(/^\s*([\w.]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
    }
  } catch {
    // sin .env.local; se usará el entorno actual
  }
}

loadEnv();

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Falta DATABASE_URL. Copia .env.example a .env.local.");
  process.exit(1);
}

const parsed = new URL(url);
const dbName = parsed.pathname.slice(1) || "kipu";

async function ensureDatabase() {
  // Conecta a la base de mantenimiento "postgres" para poder crear la nuestra.
  const admin = new URL(url);
  admin.pathname = "/postgres";
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  const { rowCount } = await client.query(
    "SELECT 1 FROM pg_database WHERE datname = $1",
    [dbName]
  );
  if (rowCount === 0) {
    await client.query(`CREATE DATABASE "${dbName}"`);
    console.log(`Base "${dbName}" creada.`);
  } else {
    console.log(`Base "${dbName}" ya existe.`);
  }
  await client.end();
}

async function runSchema() {
  const schema = readFileSync(join(root, "sql", "schema.sql"), "utf8");
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  await client.query(schema);
  await client.end();
  console.log("Esquema aplicado.");
}

await ensureDatabase();
await runSchema();
console.log("Listo ✅");
