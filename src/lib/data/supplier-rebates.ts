import "server-only";
import { createAdminClient, hasServiceKey, isSupabaseConfigured } from "@/lib/supabase/server";
import { getAccess } from "@/lib/auth/session";
import { amountCzkOf } from "@/lib/supplier-invoices/costs";
import {
  computeRebates, quarterKey, quarterRange, type Quarter, type RebateBase, type RebateJobInput, type RebateLine,
  type RebateSetting, type SupplierRebate,
} from "@/lib/supplier-rebates/model";

/**
 * Slevy dodavatelů — čtení (servisním klíčem; právo `supplier_rebates` hlídá tato vrstva: skutečný super admin
 * a uživatelé ze seznamu). Uzavřený kvartál dodavatele = zmrazený záznam supplier_rebate_periods, jinak živý výpočet.
 */
type Db = ReturnType<typeof createAdminClient>;

export interface RebateViewer { id: string; name: string; email: string; role: string; fullAccess: boolean; viewer: boolean }

export interface RebatesData {
  settings: (RebateSetting & { id: string })[];
  /** Kvartály v pořadí, jak byly vyžádány. */
  periods: { quarter: Quarter; items: SupplierRebate[] }[];
  suppliers: { id: string; name: string }[];
  /** Jen pro skutečného super admina: kdo slevy vidí. */
  viewers: RebateViewer[] | null;
  isOwner: boolean;
}

const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);
const nextDay = (iso: string) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };

export async function rebatesSession(): Promise<{ db: Db; userId: string; isOwner: boolean } | null> {
  if (!isSupabaseConfigured() || !hasServiceKey()) return null;
  const access = await getAccess();
  if (!access.user || !access.user.active || !access.can("supplier_rebates")) return null;
  return { db: createAdminClient(), userId: access.user.id, isOwner: access.user.role === "super_admin" && !access.user.fullAccess };
}

export async function loadSettings(db: Db): Promise<(RebateSetting & { id: string })[]> {
  const { data, error } = await db.from("supplier_rebates")
    .select("id, supplier_id, percent, base, valid_from, active, note, supplier:suppliers!supplier_id(name)").limit(1000);
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    id: String(r.id), supplierId: String(r.supplier_id), supplierName: String(one(r.supplier as { name?: string } | null)?.name ?? "(dodavatel)"),
    percent: num(r.percent), base: (r.base === "zakazka" ? "zakazka" : "nakup") as RebateBase,
    validFrom: (r.valid_from as string | null) ?? null, active: r.active !== false, note: (r.note as string | null) ?? null,
  })).sort((a, b) => a.supplierName.localeCompare(b.supplierName, "cs"));
}

/** Podíly dodavatelů se slevou na zakázkách vyfakturovaných a zaplacených v rozsahu dat. */
export async function loadJobInputs(db: Db, supplierIds: string[], from: string, to: string): Promise<RebateJobInput[]> {
  if (!supplierIds.length) return [];
  const { data: jobsData, error } = await db.from("orders")
    .select("id, number, title, value, paid_at, invoice_number, status, customer:customers!customer_id(name)")
    .gte("paid_at", from).lt("paid_at", nextDay(to)).not("invoice_number", "is", null)
    .not("status", "in", "(zruseno,nerealizovano)").limit(5000);
  if (error) throw new Error(error.message);
  const jobs = (jobsData ?? []) as Record<string, unknown>[];
  if (!jobs.length) return [];
  const jobIds = jobs.map((j) => String(j.id));
  const acc = new Map<string, { invoiced: number; ordered: number; missingRate: boolean }>();
  const slot = (jobId: string, supplierId: string) => {
    const k = `${jobId}|${supplierId}`;
    let v = acc.get(k);
    if (!v) { v = { invoiced: 0, ordered: 0, missingRate: false }; acc.set(k, v); }
    return v;
  };
  for (let i = 0; i < jobIds.length; i += 200) {
    const chunk = jobIds.slice(i, i + 200);
    const [pos, allocs] = await Promise.all([
      db.from("purchase_orders").select("job_id, supplier_id, total, currency, status").in("job_id", chunk).in("supplier_id", supplierIds).limit(10000),
      db.from("supplier_invoice_allocations")
        .select("job_id, amount, confirmed_at, target, invoice:supplier_invoices!invoice_id(supplier_id, currency, exchange_rate, status, duplicate_of_id, is_proforma)")
        .in("job_id", chunk).not("confirmed_at", "is", null).limit(20000),
    ]);
    if (pos.error) throw new Error(pos.error.message);
    if (allocs.error) throw new Error(allocs.error.message);
    for (const p of (pos.data ?? []) as Record<string, unknown>[]) {
      if (p.status === "navrh" || p.status === "zrusena" || !p.supplier_id) continue;
      const s = slot(String(p.job_id), String(p.supplier_id));
      // objednávka v cizí měně nemá kurz → do základu až z faktury
      if (String(p.currency ?? "CZK").toUpperCase() === "CZK") s.ordered += num(p.total);
      else s.missingRate = true;
    }
    for (const a of (allocs.data ?? []) as Record<string, unknown>[]) {
      const inv = one<Record<string, unknown>>(a.invoice as Record<string, unknown> | null);
      if (!inv || !inv.supplier_id || !supplierIds.includes(String(inv.supplier_id))) continue;
      if (a.target && a.target !== "job") continue;
      if (inv.status === "zamitnuto" || inv.duplicate_of_id || inv.is_proforma) continue;
      const s = slot(String(a.job_id), String(inv.supplier_id));
      const czk = amountCzkOf(num(a.amount), inv.currency, inv.exchange_rate);
      if (czk === null) s.missingRate = true;
      else s.invoiced += czk;
    }
  }
  const byId = new Map(jobs.map((j) => [String(j.id), j]));
  const out: RebateJobInput[] = [];
  for (const [k, v] of acc) {
    const [jobId, supplierId] = k.split("|");
    const j = byId.get(jobId);
    if (!j) continue;
    out.push({
      supplierId, jobId, jobNumber: String(j.number ?? ""), jobTitle: (j.title as string | null) ?? null,
      customerName: one(j.customer as { name?: string } | null)?.name ?? null, invoiceNumber: (j.invoice_number as string | null) ?? null,
      paidOn: String(j.paid_at).slice(0, 10), jobValue: j.value === null || j.value === undefined ? null : num(j.value),
      invoiced: Math.round(v.invoiced * 100) / 100, ordered: Math.round(v.ordered * 100) / 100, ...(v.missingRate ? { missingRate: true } : {}),
    });
  }
  return out;
}

interface PeriodRow {
  supplier_id: string; year: number; quarter: number; percent: unknown; base: string; jobs_count: number; base_amount: unknown;
  rebate_amount: unknown; lines: unknown; settled_at: string | null; settled_note: string | null; note: string | null; closed_at: string | null;
  supplier?: { name?: string } | { name?: string }[] | null;
}

function frozen(r: PeriodRow): SupplierRebate {
  return {
    supplierId: r.supplier_id, supplierName: String(one(r.supplier)?.name ?? "(dodavatel)"), percent: num(r.percent),
    base: r.base === "zakazka" ? "zakazka" : "nakup", jobsCount: r.jobs_count, baseAmount: num(r.base_amount), rebateAmount: num(r.rebate_amount),
    lines: Array.isArray(r.lines) ? (r.lines as RebateLine[]) : [], closed: true, closedAt: r.closed_at, settledAt: r.settled_at,
    settledNote: r.settled_note, note: r.note,
  };
}

/** Kvartály: uzavřené ze zmrazených záznamů, ostatní živě. */
export async function loadQuarters(db: Db, quarters: Quarter[], settings: RebateSetting[]): Promise<{ quarter: Quarter; items: SupplierRebate[] }[]> {
  if (!quarters.length) return [];
  const years = [...new Set(quarters.map((q) => q.year))];
  const { data, error } = await db.from("supplier_rebate_periods")
    .select("supplier_id, year, quarter, percent, base, jobs_count, base_amount, rebate_amount, lines, settled_at, settled_note, note, closed_at, supplier:suppliers!supplier_id(name)")
    .in("year", years).limit(5000);
  if (error) throw new Error(error.message);
  const closed = (data ?? []) as unknown as PeriodRow[];
  const from = quarters.map((q) => quarterRange(q).from).sort()[0];
  const to = quarters.map((q) => quarterRange(q).to).sort().slice(-1)[0];
  const inputs = await loadJobInputs(db, settings.filter((s) => s.active).map((s) => s.supplierId), from, to);
  return quarters.map((q) => {
    const fz = closed.filter((r) => r.year === q.year && r.quarter === q.quarter).map(frozen);
    const done = new Set(fz.map((f) => f.supplierId));
    const live = computeRebates(settings, inputs, q).filter((l) => !done.has(l.supplierId));
    return { quarter: q, items: [...fz, ...live].sort((a, b) => a.supplierName.localeCompare(b.supplierName, "cs")) };
  });
}

export async function loadViewers(db: Db): Promise<RebateViewer[]> {
  const [{ data: profiles }, { data: setting }] = await Promise.all([
    db.from("profiles").select("id, full_name, email, role, full_access, active").eq("active", true).limit(500),
    db.from("integration_settings").select("value").eq("key", "supplier_rebates_viewers").maybeSingle(),
  ]);
  const ids = new Set(String((setting as { value?: string } | null)?.value ?? "").split(",").map((x) => x.trim()).filter(Boolean));
  return ((profiles ?? []) as Record<string, unknown>[])
    .filter((p) => !(p.role === "super_admin" && p.full_access !== true))
    .map((p) => ({ id: String(p.id), name: String(p.full_name ?? "").trim() || String(p.email ?? ""), email: String(p.email ?? ""), role: String(p.role), fullAccess: p.full_access === true, viewer: ids.has(String(p.id)) }))
    .sort((a, b) => a.name.localeCompare(b.name, "cs"));
}

export async function getRebatesData(quarters: Quarter[]): Promise<RebatesData | null> {
  const s = await rebatesSession();
  if (!s) return null;
  try {
    const settings = await loadSettings(s.db);
    const [periods, sup, viewers] = await Promise.all([
      loadQuarters(s.db, quarters, settings),
      s.db.from("suppliers").select("id, name").order("name").limit(2000),
      s.isOwner ? loadViewers(s.db) : Promise.resolve(null),
    ]);
    return {
      settings, periods, viewers, isOwner: s.isOwner,
      suppliers: ((sup.data ?? []) as { id: string; name: string }[]).map((x) => ({ id: x.id, name: x.name })),
    };
  } catch (err) {
    console.error(`[data:supplier-rebates] ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

export { quarterKey };
