// Deja el sistema en blanco para empezar a capturar datos reales: borra TODOS
// los registros del usuario (finanzas, agenda, pendientes y catálogos propios)
// y conserva la cuenta con sus preferencias (nombre, moneda, plan, módulos).
//
//   node scripts/limpiar-datos.mjs --dry-run          # solo cuenta, no borra
//   node scripts/limpiar-datos.mjs                    # limpia al usuario demo
//   node scripts/limpiar-datos.mjs --usuario gabo2495
//   node scripts/limpiar-datos.mjs --todos            # todos los usuarios
//
// Antes de borrar deja un respaldo JSON (backup-datos-<fecha>.json) por si hace
// falta volver atrás.
import { readFileSync, writeFileSync } from "node:fs";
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
const dryRun = args.includes("--dry-run");
const todos = args.includes("--todos");
const idx = args.indexOf("--usuario");
const usuarioArg = idx !== -1 ? args[idx + 1] : null;

// Orden de borrado: primero lo que apunta a otras tablas.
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

const existentes = [];
for (const t of TABLAS) {
  const r = await c.query(`SELECT to_regclass($1) AS t`, [t]);
  if (r.rows[0].t) existentes.push(t);
}

const respaldo = {};
let totalFilas = 0;

for (const u of usuarios) {
  await c.query(`SELECT set_config('app.usuario_id', $1, false)`, [u.id]);
  console.log(`\n· ${u.usuario}`);
  respaldo[u.usuario] = {};

  for (const t of existentes) {
    const filas = (await c.query(`SELECT * FROM ${t}`)).rows;
    if (filas.length === 0) continue;
    respaldo[u.usuario][t] = filas;
    totalFilas += filas.length;
    console.log(`    ${String(filas.length).padStart(4)}  ${t}`);
  }
}

if (totalFilas === 0) {
  console.log("\nNo hay nada que borrar: el sistema ya está limpio.");
  await c.end();
  process.exit(0);
}

if (dryRun) {
  console.log(`\n(dry-run) Se borrarían ${totalFilas} filas. No se tocó nada.`);
  await c.end();
  process.exit(0);
}

const sello = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "").replace(/(\d{8})(\d{4})/, "$1-$2");
const rutaRespaldo = join(root, `backup-datos-${sello}.json`);
writeFileSync(rutaRespaldo, JSON.stringify(respaldo, null, 2), "utf8");
console.log(`\nRespaldo: ${rutaRespaldo}`);

let borradas = 0;
for (const u of usuarios) {
  await c.query(`SELECT set_config('app.usuario_id', $1, false)`, [u.id]);
  await c.query("BEGIN");
  try {
    for (const t of existentes) {
      const r = await c.query(`DELETE FROM ${t}`);
      borradas += r.rowCount ?? 0;
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    console.error(`Falló en ${u.usuario}:`, e.message);
    process.exit(1);
  }
  console.log(`· ${u.usuario}: limpio`);
}

console.log(`\n${borradas} filas borradas. Las cuentas de usuario y sus preferencias quedan intactas ✅`);
await c.end();
