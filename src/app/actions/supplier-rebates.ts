"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { invalidateSettingsCache } from "@/lib/settings";
import { todayIso } from "@/lib/jobs/mapping";
import { loadQuarters, loadSettings, rebatesSession } from "@/lib/data/supplier-rebates";
import { isFinishedQuarter, quarterKey, type Quarter, type RebateBase } from "@/lib/supplier-rebates/model";

/**
 * Slevy dodavatelů — zápisy. Právo `supplier_rebates` (skutečný super admin + vyjmenovaní uživatelé);
 * kdo slevy vidí, mění jen skutečný super admin. Zápis servisním klíčem, vše do audit logu.
 */
type Fail = { ok: false; error: string };
type Ok = { ok: true };
const NO_RIGHT = "K této akci nemáš oprávnění.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function done(): Ok {
  try { revalidatePath("/supplier-rebates"); } catch { /* mimo požadavek Next.js */ }
  return { ok: true };
}
const validQuarter = (q: Quarter) => Number.isInteger(q?.year) && q.year >= 2000 && q.year <= 2200 && [1, 2, 3, 4].includes(q?.quarter);

export async function saveSupplierRebate(input: {
  supplierId: string; percent: number; base: RebateBase; validFrom: string | null; active: boolean; note: string | null;
}): Promise<Ok | Fail> {
  const s = await rebatesSession();
  if (!s) return { ok: false, error: NO_RIGHT };
  if (!UUID.test(String(input.supplierId))) return { ok: false, error: "Vyber dodavatele." };
  const percent = Number(input.percent);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) return { ok: false, error: "Sleva musí být 0–100 %." };
  const base: RebateBase = input.base === "zakazka" ? "zakazka" : "nakup";
  const validFrom = input.validFrom && DATE.test(input.validFrom) ? input.validFrom : null;
  const row = {
    supplier_id: input.supplierId, percent: Math.round(percent * 1000) / 1000, base, valid_from: validFrom, active: input.active !== false,
    note: (input.note ?? "").trim().slice(0, 500) || null, updated_by: s.userId, updated_at: new Date().toISOString(),
  };
  const { data: before } = await s.db.from("supplier_rebates").select("id, percent, base, valid_from, active").eq("supplier_id", input.supplierId).maybeSingle();
  const res = before
    ? await s.db.from("supplier_rebates").update(row).eq("id", (before as { id: string }).id)
    : await s.db.from("supplier_rebates").insert({ ...row, created_by: s.userId });
  if (res.error) return { ok: false, error: `Slevu se nepodařilo uložit: ${res.error.message}` };
  await logAudit({ action: before ? "supplier_rebate_updated" : "supplier_rebate_created", entity: "supplier_rebates", entityId: input.supplierId, diff: { before: before ?? null, after: row } });
  return done();
}

export async function deleteSupplierRebate(supplierId: string): Promise<Ok | Fail> {
  const s = await rebatesSession();
  if (!s) return { ok: false, error: NO_RIGHT };
  if (!UUID.test(String(supplierId))) return { ok: false, error: "Neplatný dodavatel." };
  const { data: before } = await s.db.from("supplier_rebates").select("percent, base, valid_from, active").eq("supplier_id", supplierId).maybeSingle();
  const { error } = await s.db.from("supplier_rebates").delete().eq("supplier_id", supplierId);
  if (error) return { ok: false, error: `Slevu se nepodařilo zrušit: ${error.message}` };
  await logAudit({ action: "supplier_rebate_deleted", entity: "supplier_rebates", entityId: supplierId, diff: { before: before ?? null } });
  return done();
}

/** Uzavře kvartál: zmrazí aktuální výpočet (jednoho dodavatele, nebo všech ještě neuzavřených). */
export async function closeRebateQuarter(q: Quarter, supplierId?: string): Promise<(Ok & { closed: number }) | Fail> {
  const s = await rebatesSession();
  if (!s) return { ok: false, error: NO_RIGHT };
  if (!validQuarter(q)) return { ok: false, error: "Neplatné čtvrtletí." };
  if (!isFinishedQuarter(q, todayIso())) return { ok: false, error: "Čtvrtletí ještě neskončilo — uzavřít jde až po jeho konci." };
  try {
    const settings = await loadSettings(s.db);
    const [period] = await loadQuarters(s.db, [q], settings);
    const items = period.items.filter((i) => !i.closed && (!supplierId || i.supplierId === supplierId));
    if (!items.length) return { ok: false, error: "Není co uzavřít." };
    const { error } = await s.db.from("supplier_rebate_periods").insert(items.map((i) => ({
      supplier_id: i.supplierId, year: q.year, quarter: q.quarter, percent: i.percent, base: i.base, jobs_count: i.jobsCount,
      base_amount: i.baseAmount, rebate_amount: i.rebateAmount, lines: i.lines, note: i.note ?? null, closed_by: s.userId,
    })));
    if (error) return { ok: false, error: `Čtvrtletí se nepodařilo uzavřít: ${error.message}` };
    await logAudit({ action: "supplier_rebate_quarter_closed", entity: "supplier_rebate_periods", diff: { quarter: quarterKey(q), suppliers: items.map((i) => ({ id: i.supplierId, name: i.supplierName, rebate: i.rebateAmount })) } });
    return { ...done(), closed: items.length };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Čtvrtletí se nepodařilo uzavřít." };
  }
}

/** Znovu otevře uzavřený kvartál dodavatele (smaže zmrazený záznam → počítá se znovu živě). */
export async function reopenRebateQuarter(q: Quarter, supplierId: string): Promise<Ok | Fail> {
  const s = await rebatesSession();
  if (!s) return { ok: false, error: NO_RIGHT };
  if (!validQuarter(q) || !UUID.test(String(supplierId))) return { ok: false, error: "Neplatné zadání." };
  const { data: before } = await s.db.from("supplier_rebate_periods").select("id, rebate_amount, settled_at").eq("supplier_id", supplierId).eq("year", q.year).eq("quarter", q.quarter).maybeSingle();
  if (!before) return { ok: false, error: "Čtvrtletí není uzavřené." };
  if ((before as { settled_at: string | null }).settled_at) return { ok: false, error: "Sleva je už vyúčtovaná — nejdřív zruš vyúčtování." };
  const { error } = await s.db.from("supplier_rebate_periods").delete().eq("id", (before as { id: string }).id);
  if (error) return { ok: false, error: `Nepodařilo se otevřít: ${error.message}` };
  await logAudit({ action: "supplier_rebate_quarter_reopened", entity: "supplier_rebate_periods", entityId: supplierId, diff: { quarter: quarterKey(q), before } });
  return done();
}

/** Vyúčtováno (dobropis / zápočet) dne — nebo zrušení vyúčtování (settledAt = null). */
export async function settleRebateQuarter(q: Quarter, supplierId: string, settledAt: string | null, note?: string | null): Promise<Ok | Fail> {
  const s = await rebatesSession();
  if (!s) return { ok: false, error: NO_RIGHT };
  if (!validQuarter(q) || !UUID.test(String(supplierId))) return { ok: false, error: "Neplatné zadání." };
  if (settledAt !== null && !DATE.test(settledAt)) return { ok: false, error: "Neplatné datum vyúčtování." };
  const { data, error } = await s.db.from("supplier_rebate_periods")
    .update({ settled_at: settledAt, settled_note: settledAt ? (note ?? "").trim().slice(0, 300) || null : null })
    .eq("supplier_id", supplierId).eq("year", q.year).eq("quarter", q.quarter).select("id");
  if (error) return { ok: false, error: `Nepodařilo se uložit: ${error.message}` };
  if (!(data ?? []).length) return { ok: false, error: "Nejdřív čtvrtletí uzavři." };
  await logAudit({ action: settledAt ? "supplier_rebate_settled" : "supplier_rebate_unsettled", entity: "supplier_rebate_periods", entityId: supplierId, diff: { quarter: quarterKey(q), settledAt, note: note ?? null } });
  return done();
}

/** Kdo slevy vidí (kromě majitele) — jen skutečný super admin. */
export async function setRebateViewers(ids: string[]): Promise<Ok | Fail> {
  const s = await rebatesSession();
  if (!s || !s.isOwner) return { ok: false, error: NO_RIGHT };
  const clean = [...new Set((Array.isArray(ids) ? ids : []).map(String).filter((x) => UUID.test(x)))].slice(0, 50);
  const { data: before } = await s.db.from("integration_settings").select("value").eq("key", "supplier_rebates_viewers").maybeSingle();
  const { error } = await s.db.from("integration_settings").upsert({ key: "supplier_rebates_viewers", value: clean.join(",") }, { onConflict: "key" });
  if (error) return { ok: false, error: `Nepodařilo se uložit: ${error.message}` };
  invalidateSettingsCache();
  await logAudit({ action: "supplier_rebate_viewers_changed", entity: "integration_settings", diff: { before: (before as { value?: string } | null)?.value ?? "", after: clean.join(",") } });
  try { revalidatePath("/", "layout"); } catch { /* mimo požadavek */ }
  return done();
}
