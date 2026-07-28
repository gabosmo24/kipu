"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";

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
         ON CONFLICT (month, category, subcategory, scenario) DO UPDATE SET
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
