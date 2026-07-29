"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { getFinancialAccounts, accountsOverview } from "@/lib/finanzas/queries";

export type BudgetState = { ok: boolean; updated: number; errors: string[] };

const CLASSES = new Set(["fijo", "variable", "discrecional", "deuda", "ahorro"]);

// Guarda el presupuesto de un mes por categoría (nivel categoría, subcategory='').
// Campos: month, budget_<cat>, class_<cat>, active_<cat>, maxpct_<cat>.
export async function saveBudgetsAction(
  _prev: BudgetState,
  fd: FormData
): Promise<BudgetState> {
  const month = String(fd.get("month") ?? "").trim();
  if (!/^\d{4}-\d{2}$/.test(month)) return { ok: false, updated: 0, errors: ["Mes inválido"] };
  const scenario = String(fd.get("scenario") ?? "base").trim() || "base";

  const entries: Array<{ category: string; centavos: number }> = [];
  for (const [key, val] of fd.entries()) {
    if (!key.startsWith("budget_")) continue;
    const category = key.slice("budget_".length);
    const raw = String(val ?? "").replace(/[^0-9.\-]/g, "").trim();
    const pesos = raw === "" || raw === "-" ? 0 : Number(raw);
    if (!Number.isFinite(pesos) || pesos < 0) continue;
    entries.push({ category, centavos: Math.round(pesos * 100) });
  }

  const errors: string[] = [];
  let updated = 0;
  for (const e of entries) {
    const active = fd.get(`active_${e.category}`) === "0" ? false : true;
    const clsRaw = String(fd.get(`class_${e.category}`) ?? "");
    const cls = CLASSES.has(clsRaw) ? clsRaw : "discrecional";
    const pctRaw = Number(String(fd.get(`maxpct_${e.category}`) ?? "").trim());
    const maxPct = Number.isFinite(pctRaw) && pctRaw > 0 && pctRaw <= 100 ? pctRaw / 100 : null;
    try {
      await query(
        `INSERT INTO budgets (month, category, subcategory, scenario,
                              monthly_centavos, spend_class, max_pct_income, active)
         VALUES ($1,$2,'',$3,$4,$5,$6,$7)
         ON CONFLICT (usuario_id, month, category, subcategory, scenario) DO UPDATE SET
           monthly_centavos = EXCLUDED.monthly_centavos,
           spend_class = EXCLUDED.spend_class,
           max_pct_income = EXCLUDED.max_pct_income,
           active = EXCLUDED.active`,
        [month, e.category, scenario, e.centavos, cls, maxPct, active]
      );
      updated++;
    } catch (err) {
      errors.push(`${e.category}: ${err instanceof Error ? err.message : "err"}`);
    }
  }

  revalidatePath("/finanzas/flujo");
  revalidatePath("/finanzas/presupuesto");
  return { ok: errors.length === 0, updated, errors };
}

/* ---- Objetivos / metas ---- */

export type GoalState = { ok: boolean; errors: string[] };
const GOAL_TYPES = new Set(["ahorro", "reducir_gasto", "pagar_deuda", "fondo_emergencia", "compra"]);

export async function saveGoalAction(_prev: GoalState, fd: FormData): Promise<GoalState> {
  const editId = String(fd.get("id") ?? "").trim();
  const name = String(fd.get("name") ?? "").trim();
  const typeRaw = String(fd.get("goal_type") ?? "").trim();
  const goalType = GOAL_TYPES.has(typeRaw) ? typeRaw : "ahorro";
  const targetRaw = String(fd.get("target") ?? "").replace(/[^0-9.]/g, "").trim();
  const target = Math.round((Number(targetRaw) || 0) * 100);
  const targetDateRaw = String(fd.get("target_date") ?? "").trim();
  const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(targetDateRaw) ? targetDateRaw : null;
  const accountId = String(fd.get("account_id") ?? "").trim() || null;
  const category = String(fd.get("category") ?? "").trim() || null;
  const notes = String(fd.get("notes") ?? "").trim() || null;

  const errors: string[] = [];
  if (!name) errors.push("Nombre requerido");
  if (goalType !== "pagar_deuda" && target <= 0) errors.push("Monto objetivo requerido");
  if (goalType === "reducir_gasto" && !category)
    errors.push("Categoría requerida para reducir gasto");
  if (errors.length) return { ok: false, errors };

  // Baseline = snapshot del valor actual al CREAR (fijo).
  let baselineFinal: number | null = null;
  if (!editId && goalType !== "reducir_gasto") {
    const accounts = await getFinancialAccounts();
    const ov = accountsOverview(accounts);
    if (accountId) {
      const acc = accounts.find((a) => a.id === accountId);
      baselineFinal = acc ? Math.round(Number(acc.balance) * 100) : null;
    } else if (goalType === "pagar_deuda") {
      baselineFinal = Math.round(ov.pasivos * 100);
    } else {
      baselineFinal = Math.round(ov.activos * 100);
    }
  }

  try {
    if (editId) {
      await query(
        `UPDATE goals SET name=$1, goal_type=$2, target_centavos=$3, target_date=$4,
                          category=$5, account_id=$6, notes=$7 WHERE id=$8`,
        [name, goalType, target, targetDate, category, accountId, notes, editId]
      );
    } else {
      await query(
        `INSERT INTO goals (name, goal_type, target_centavos, target_date, category, account_id, baseline_centavos, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [name, goalType, target, targetDate, category, accountId, baselineFinal, notes]
      );
    }
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidatePath("/finanzas/presupuesto");
  return { ok: true, errors: [] };
}

export async function deleteGoalAction(id: string) {
  await query(`DELETE FROM goals WHERE id = $1`, [id]);
  revalidatePath("/finanzas/presupuesto");
}

/* ---- Subcategorías (catálogo para etiquetado/presupuesto) ---- */

export type SubcatState = { ok: boolean; errors: string[] };

export async function saveSubcategoryAction(
  _prev: SubcatState,
  fd: FormData
): Promise<SubcatState> {
  const category = String(fd.get("category") ?? "").trim();
  const label = String(fd.get("label") ?? "").trim();
  if (!category || !label) return { ok: false, errors: ["Categoría y nombre requeridos"] };
  const slug = label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!slug) return { ok: false, errors: ["Nombre inválido"] };
  const id = `${category}-${slug}`;
  try {
    await query(
      `INSERT INTO subcategories (id, category, label, active) VALUES ($1,$2,$3,true)
       ON CONFLICT (usuario_id, id) DO UPDATE SET label = EXCLUDED.label, active = true`,
      [id, category, label]
    );
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }
  revalidatePath("/finanzas/presupuesto");
  return { ok: true, errors: [] };
}

export async function deleteSubcategoryAction(id: string) {
  await query(`DELETE FROM subcategories WHERE id = $1`, [id]);
  revalidatePath("/finanzas/presupuesto");
}
