// Reconstruye el historial de pagos de un crédito que ya venía andando, para
// tenerlo de referencia en Kipu. Es una ESTIMACIÓN: se ancla a datos duros
// (monto original, saldo de hoy y el último pago real) y reparte el resto.
//
// Cómo cuadra:
//   · La suma de los capitales = monto original − saldo de hoy (exacto).
//   · El último pago es el real del estado de cuenta (no se estima).
//   · Los pagos suben por escalones anuales, del primero al de hoy.
//   · La tasa histórica se resuelve para que los pagos anteriores dejen el
//     saldo justo antes del último pago (así el historial cierra).
//
// No genera egresos en las cuentas: es historial del crédito, no dinero
// moviéndose otra vez. Tampoco toca el saldo ni el contador de mensualidades.
//
//   node scripts/reconstruir-pagos-credito.mjs --credito "Crédito Hipotecario" \
//     --pagos 38 --primer-pago 18500 --ultimo 2026-07-03 \
//     --capital 2899.78 --interes 17460.25 \
//     --concepto "Vida y desempleo=1226.48" --concepto "Daños hipotecarios=500.27"
//
//   ...agrega --aplicar para escribir (sin él solo muestra el plan).
import { readFileSync } from "node:fs";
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

/* ---- argumentos ---- */
const args = process.argv.slice(2);
const flag = (nombre, def = null) => {
  const i = args.indexOf(`--${nombre}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const flags = (nombre) =>
  args.reduce((acc, a, i) => (a === `--${nombre}` && args[i + 1] ? [...acc, args[i + 1]] : acc), []);
const num = (v) => Number(String(v ?? "").replace(/[^0-9.\-]/g, ""));
const cent = (v) => Math.round(num(v) * 100);

const credito = flag("credito");
const nPagos = Number(flag("pagos", "0"));
const primerPago = cent(flag("primer-pago", "0"));
const ultimaFecha = flag("ultimo");
const ultCapital = cent(flag("capital", "0"));
const ultInteres = cent(flag("interes", "0"));
const conceptos = flags("concepto").map((c) => {
  const [label, monto] = c.split("=");
  return { label: label.trim(), centavos: cent(monto) };
});
const aplicar = args.includes("--aplicar");

if (!credito || !nPagos || !primerPago || !ultimaFecha || !ultCapital) {
  console.error("Faltan datos. Ve el encabezado del script para el uso.");
  process.exit(1);
}

const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
const u = await c.query(`SELECT id FROM usuarios WHERE usuario = $1 OR $1 IS NULL LIMIT 1`, [
  flag("usuario"),
]);
await c.query(`SELECT set_config('app.usuario_id', $1, false)`, [u.rows[0].id]);

const cuentas = await c.query(
  `SELECT id, name, balance_centavos, total_principal_centavos, due_day
     FROM financial_accounts
    WHERE kind = 'credito' AND (id::text = $1 OR name ILIKE $1)`,
  [credito]
);
if (cuentas.rows.length !== 1) {
  console.error(`Se esperaba un crédito y hubo ${cuentas.rows.length}.`);
  process.exit(1);
}
const cta = cuentas.rows[0];
const saldoHoy = Number(cta.balance_centavos);
const original = Number(cta.total_principal_centavos ?? 0);
if (!original) {
  console.error("El crédito no tiene monto original capturado; sin eso no se puede cuadrar.");
  process.exit(1);
}

const yaHay = Number(
  (await c.query(`SELECT count(*)::int n FROM credit_payments WHERE account_id = $1`, [cta.id]))
    .rows[0].n
);
if (yaHay > 0 && !args.includes("--rehacer")) {
  console.error(`Ese crédito ya tiene ${yaHay} pago(s). Usa --rehacer para reemplazar los reconstruidos.`);
  process.exit(1);
}

/* ---- el plan ---- */
const segurosUlt = conceptos.reduce((s, x) => s + x.centavos, 0);
const ultTotal = ultCapital + ultInteres + segurosUlt;
const saldoAntesUlt = saldoHoy + ultCapital;
const escalones = Math.floor((nPagos - 1) / 12); // cuántos aumentos hubo
const g = escalones > 0 ? Math.pow(ultTotal / primerPago, 1 / escalones) - 1 : 0;
const nivel = (n) => Math.round(primerPago * Math.pow(1 + g, Math.floor((n - 1) / 12)));
const seguros = (n) =>
  Math.round(segurosUlt * Math.pow(1 + g, Math.floor((n - 1) / 12) - escalones));

// Tasa histórica que hace que los pagos previos dejen el saldo justo antes del último.
function simular(tasaPct) {
  let s = original;
  const filas = [];
  for (let n = 1; n < nPagos; n++) {
    const interes = Math.round(s * (tasaPct / 1200));
    const seg = seguros(n);
    const capital = nivel(n) - seg - interes;
    filas.push({ n, total: nivel(n), interes, seg, capital, saldoAntes: s });
    s -= capital;
  }
  return { saldoFinal: s, filas };
}
let lo = 0.5;
let hi = 30;
for (let k = 0; k < 300; k++) {
  const m = (lo + hi) / 2;
  if (simular(m).saldoFinal < saldoAntesUlt) lo = m;
  else hi = m;
}
const tasaHist = (lo + hi) / 2;
const { filas, saldoFinal } = simular(tasaHist);

// El redondeo deja unos centavos: se ajustan en el interés del primer pago.
const desfase = saldoFinal - saldoAntesUlt;
if (desfase !== 0) {
  filas[0].interes -= desfase;
  filas[0].capital += desfase;
}

// Fechas: el último pago manda y de ahí hacia atrás, mes por mes.
const fechaDe = (n) => {
  const [y, m, d] = ultimaFecha.split("-").map(Number);
  const atras = nPagos - n;
  const base = new Date(Date.UTC(y, m - 1 - atras, 1));
  const ultimo = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
  base.setUTCDate(Math.min(d, ultimo));
  return base.toISOString().slice(0, 10);
};

const proporcion = segurosUlt > 0 ? conceptos.map((x) => x.centavos / segurosUlt) : [];
const desgloseDe = (n) => {
  const seg = seguros(n);
  const partes = conceptos.map((x, i) => ({
    label: x.label,
    centavos: Math.round(seg * proporcion[i]),
  }));
  // Que las partes sumen exactamente los seguros de ese pago.
  const dif = seg - partes.reduce((s, p) => s + p.centavos, 0);
  if (partes.length > 0) partes[0].centavos += dif;
  return partes;
};

const todos = [
  ...filas.map((f) => ({
    ...f,
    fecha: fechaDe(f.n),
    conceptos: desgloseDe(f.n),
    nota: "Reconstruido (estimado)",
  })),
  {
    n: nPagos,
    fecha: ultimaFecha,
    total: ultTotal,
    interes: ultInteres,
    seg: segurosUlt,
    capital: ultCapital,
    saldoAntes: saldoAntesUlt,
    conceptos,
    nota: "Último pago (estado de cuenta)",
  },
];

const f = (cs) => (cs / 100).toLocaleString("es-MX", { minimumFractionDigits: 2 });
const sum = (k) => todos.reduce((s, x) => s + x[k], 0);
console.log(`Crédito: ${cta.name}`);
console.log(`Monto original ${f(original)} · saldo hoy ${f(saldoHoy)} · ${nPagos} pagos`);
console.log(`Escalón anual del pago: ${(g * 100).toFixed(2)}% · tasa histórica: ${tasaHist.toFixed(3)}%`);
console.log("");
for (const x of todos) {
  if (x.n <= 2 || x.n >= nPagos - 1 || x.n % 12 === 1) {
    console.log(
      `  ${String(x.n).padStart(2)} ${x.fecha}  pago ${f(x.total).padStart(10)}  ` +
        `int ${f(x.interes).padStart(9)}  cap ${f(x.capital).padStart(9)}  seg ${f(x.seg).padStart(8)}`
    );
  }
}
console.log("");
console.log(`Totales: capital ${f(sum("capital"))} · intereses ${f(sum("interes"))} · seguros ${f(sum("seg"))}`);
console.log(`Pagado en total: ${f(sum("total"))}`);
console.log(`Comprobación capital = original − saldo hoy: ${f(original - saldoHoy)}`);

if (!aplicar) {
  console.log("\n(vista previa; agrega --aplicar para guardar)");
  await c.end();
  process.exit(0);
}

if (yaHay > 0) {
  const del = await c.query(`DELETE FROM credit_payments WHERE account_id = $1 AND event_id IS NULL`, [
    cta.id,
  ]);
  console.log(`\nBorrados ${del.rowCount} pago(s) sin movimiento asociado.`);
}
for (const x of todos) {
  await c.query(
    `INSERT INTO credit_payments
       (account_id, paid_on, amount_centavos, interest_centavos, principal_centavos,
        extras_centavos, saldo_antes_centavos, nota, desglose)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`,
    [cta.id, x.fecha, x.total, x.interes, x.capital, x.seg, x.saldoAntes, x.nota, JSON.stringify(x.conceptos)]
  );
}
console.log(`\nGuardados ${todos.length} pagos ✅ (el saldo y el contador no se tocaron)`);
await c.end();
