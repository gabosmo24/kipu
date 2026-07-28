// Aplica sql/schema.sql a la base de Kipu usando el driver pg (psql no está en WSL).
//
//   node scripts/db-setup.mjs
//
// Lee DATABASE_URL de .env.local. La base "kipu" y el rol "kipu_app" se crean
// una sola vez con el superusuario (ver README/CLAUDE.md); este script solo
// crea/actualiza las tablas.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Carga mínima de .env.local (sin dependencias).
try {
  const raw = readFileSync(join(root, ".env.local"), "utf8");
  for (const line of raw.split("\n")) {
    const m = line.match(/^\s*([\w.]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
} catch {
  // sin .env.local; se usará el entorno actual
}

if (!process.env.DATABASE_URL) {
  console.error("Falta DATABASE_URL. Copia .env.example a .env.local.");
  process.exit(1);
}

const schema = readFileSync(join(root, "sql", "schema.sql"), "utf8");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
await client.query(schema);
await client.end();
console.log("Esquema aplicado ✅");
