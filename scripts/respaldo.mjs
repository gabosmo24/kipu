// Respaldo de los datos, sin borrar nada.
//
//   npm run db:respaldo                    # el usuario de siempre
//   node scripts/respaldo.mjs --usuario X
//   node scripts/respaldo.mjs --todos
//
// El JSON queda en `respaldos/`, que está en .gitignore: son datos reales de
// finanzas —cuentas, saldos, deudas, nombres de personas— y no tienen por qué
// viajar a GitHub. La carpeta vive dentro del repo para tenerlos a la mano al
// trabajar, no para versionarlos.
//
// Hasta hoy la única forma de sacar un respaldo era `limpiar-datos.mjs`, que lo
// deja **antes de borrar todo**. Servía de red, pero obligaba a correr un script
// destructivo para conseguirlo. Este solo lee.
//
// El formato es el mismo que el de `limpiar-datos.mjs`, así que un respaldo de
// cualquiera de los dos sirve para lo mismo.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
try {
  const raw = readFileSync(join(root, ".env.local"), "utf8");
  for (const line of raw.split("\n")) {
    const m = line.match(/^\s*([\w.]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
} catch {}

const args = process.argv.slice(2);
const todos = args.includes("--todos");
const idx = args.indexOf("--usuario");
const usuarioArg = idx !== -1 ? args[idx + 1] : null;

// Las mismas tablas que limpia `limpiar-datos.mjs`: si una se queda fuera de
// aquí, el respaldo no serviría para volver atrás de un borrado.
const TABLAS = [
  "credit_payments",
  "credit_snapshots",
  "financial_events",
  "card_transactions",
  "installment_plans",
  "receivables",
  "income_streams",
  "budgets",
  "subcategories",
  "recurring_items",
  "goals",
  "financial_accounts",
  "tareas",
  "proyectos",
  "agenda_eventos",
  "pendientes",
  "categorias_usuario",
  "frentes",
  "deudores",
  // Estas no se borran nunca, pero sí se respaldan: reconstruir el historial de
  // alertas y de corridas del cron a mano sería imposible.
  "alertas",
  "alerta_reglas",
  "cron_corridas",
];

const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();

const usuarios = todos
  ? (await c.query(`SELECT id, usuario FROM usuarios ORDER BY usuario`)).rows
  : (
      await c.query(`SELECT id, usuario FROM usuarios WHERE usuario = $1`, [
        usuarioArg ?? "gabo2495",
      ])
    ).rows;

if (usuarios.length === 0) {
  console.error("No encontré ese usuario. Usa --usuario <username> o --todos.");
  process.exit(1);
}

// Una tabla puede no existir todavía si falta correr una migración: se salta en
// vez de tirar el respaldo entero.
const existentes = [];
for (const t of TABLAS) {
  const r = await c.query(`SELECT to_regclass($1) AS t`, [t]);
  if (r.rows[0].t) existentes.push(t);
}

const respaldo = {};
let totalFilas = 0;

for (const u of usuarios) {
  // Sin esto, RLS devolvería cero filas: el respaldo saldría vacío y parecería
  // correcto.
  await c.query(`SELECT set_config('app.usuario_id', $1, false)`, [u.id]);
  console.log(`\n· ${u.usuario}`);
  respaldo[u.usuario] = {};

  for (const t of existentes) {
    const filas = (await c.query(`SELECT * FROM ${t}`)).rows;
    if (filas.length === 0) continue;
    respaldo[u.usuario][t] = filas;
    totalFilas += filas.length;
    console.log(`    ${String(filas.length).padStart(5)}  ${t}`);
  }
}

await c.end();

if (totalFilas === 0) {
  console.error("\nNo se respaldó nada: no hay datos para ese usuario.");
  process.exit(1);
}

const sello = new Date()
  .toISOString()
  .slice(0, 16)
  .replace(/[-:T]/g, "")
  .replace(/(\d{8})(\d{4})/, "$1-$2");
const carpeta = join(root, "respaldos");
mkdirSync(carpeta, { recursive: true });
const ruta = join(carpeta, `kipu-${sello}.json`);
writeFileSync(ruta, JSON.stringify(respaldo, null, 2), "utf8");

console.log(`\n${totalFilas} filas en ${existentes.length} tablas`);
console.log(`Respaldo: ${ruta}`);
