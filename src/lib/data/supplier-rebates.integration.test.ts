import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { createHmac } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Slevy dodavatelů proti lokálnímu Supabase: základ z potvrzených faktur dodavatele (jinak z objednávek),
 * zakázka do kvartálu podle dne zaplacení, jen vyfakturované a zaplacené, uzavření kvartálu = zmrazení,
 * RLS (čte jen super admin a vyjmenovaní). Spuštění:
 *   LOCAL_SUPABASE=1 npx vitest run src/lib/data/supplier-rebates.integration.test.ts
 */
const ENABLED = process.env.LOCAL_SUPABASE === "1";

function loadEnv(): Record<string, string> {
  const file = path.resolve(process.cwd(), ".local-supabase/env");
  if (!existsSync(file)) return {};
  const out: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: vi.fn(), hasServiceKey: () => true, isSupabaseConfigured: () => true }));
vi.mock("@/lib/auth/session", () => ({ getAccess: vi.fn() }));

const env = loadEnv();
const TAG = `RB${Date.now().toString(36).toUpperCase()}`;
const Q4 = { year: 2026, quarter: 4 };
const Q3 = { year: 2026, quarter: 3 };

describe.skipIf(!ENABLED)("slevy dodavatelů — data", () => {
  let db: SupabaseClient;
  let supA = "", supB = "";
  const jobs: Record<string, string> = {};
  let invoiceId = "";

  async function ins<T = { id: string }>(table: string, row: Record<string, unknown>): Promise<T> {
    const { data, error } = await db.from(table).insert(row).select("*").single();
    if (error) throw new Error(`${table}: ${error.message}`);
    return data as T;
  }

  beforeAll(async () => {
    db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
    supA = (await ins("suppliers", { name: `${TAG} Kalírna` })).id;
    supB = (await ins("suppliers", { name: `${TAG} Brusírna` })).id;
    const job = async (key: string, row: Record<string, unknown>) => {
      jobs[key] = (await ins("orders", { number: `${TAG}-${key}`, title: `Zakázka ${key}`, value: 100000, ...row })).id;
    };
    await job("paidQ4", { invoice_number: `FV-${TAG}-1`, paid_at: "2026-11-10" });
    await job("paidQ4b", { invoice_number: `FV-${TAG}-2`, paid_at: "2026-12-31" });
    await job("paidQ3", { invoice_number: `FV-${TAG}-3`, paid_at: "2026-09-30" });
    await job("unpaid", { invoice_number: `FV-${TAG}-4` });
    await job("notInvoiced", { paid_at: "2026-11-11" });
    // paidQ4: faktura dodavatele A 20 000 (potvrzená) + objednávka 25 000 → platí faktura
    for (const k of ["paidQ4", "paidQ4b", "paidQ3", "unpaid", "notInvoiced"]) {
      await ins("purchase_orders", { job_id: jobs[k], supplier_id: supA, status: "potvrzena", currency: "CZK", total: 25000 });
    }
    await ins("purchase_orders", { job_id: jobs.paidQ4, supplier_id: supA, status: "zrusena", currency: "CZK", total: 99999 });
    await ins("purchase_orders", { job_id: jobs.paidQ4, supplier_id: supB, status: "dodana", currency: "CZK", total: 5000 });
    invoiceId = (await ins("supplier_invoices", { supplier_id: supA, currency: "CZK", status: "zpracovano", total_net: 27000, total_vat: 5670, total_gross: 32670 })).id;
    await ins("supplier_invoice_allocations", { invoice_id: invoiceId, target: "job", job_id: jobs.paidQ4, amount: 20000, confirmed_at: new Date().toISOString() });
    await ins("supplier_invoice_allocations", { invoice_id: invoiceId, target: "job", job_id: jobs.paidQ4b, amount: 7000 }); // nepotvrzená → nepočítá se
    await ins("supplier_rebates", { supplier_id: supA, percent: 2.5, base: "nakup" });
    await ins("supplier_rebates", { supplier_id: supB, percent: 1, base: "zakazka", valid_from: "2026-10-01" });
  });

  afterAll(async () => {
    if (!db) return;
    await db.from("supplier_rebate_periods").delete().in("supplier_id", [supA, supB]);
    await db.from("supplier_rebates").delete().in("supplier_id", [supA, supB]);
    await db.from("supplier_invoice_allocations").delete().eq("invoice_id", invoiceId);
    await db.from("supplier_invoices").delete().eq("id", invoiceId);
    await db.from("purchase_orders").delete().in("job_id", Object.values(jobs));
    await db.from("orders").delete().in("id", Object.values(jobs));
    await db.from("suppliers").delete().in("id", [supA, supB]);
  });

  it("počítá jen vyfakturované a zaplacené zakázky, kvartál podle dne zaplacení", async () => {
    const { loadSettings, loadQuarters } = await import("./supplier-rebates");
    const settings = (await loadSettings(db as never)).filter((s) => [supA, supB].includes(s.supplierId));
    expect(settings).toHaveLength(2);
    const [q4, q3] = await loadQuarters(db as never, [Q4, Q3], settings);
    const a4 = q4.items.find((i) => i.supplierId === supA)!;
    expect(a4.lines.map((l) => l.jobNumber)).toEqual([`${TAG}-paidQ4`, `${TAG}-paidQ4b`]);
    expect(a4.lines[0]).toMatchObject({ source: "faktury", baseAmount: 20000, rebate: 500 });
    expect(a4.lines[1]).toMatchObject({ source: "objednavky", baseAmount: 25000, rebate: 625 });
    expect(a4).toMatchObject({ jobsCount: 2, baseAmount: 45000, rebateAmount: 1125, closed: false });
    const b4 = q4.items.find((i) => i.supplierId === supB)!;
    expect(b4).toMatchObject({ jobsCount: 1, baseAmount: 100000, rebateAmount: 1000 });
    const a3 = q3.items.find((i) => i.supplierId === supA)!;
    expect(a3.lines.map((l) => l.jobNumber)).toEqual([`${TAG}-paidQ3`]);
    expect(a3.rebateAmount).toBe(625);
    // B platí až od 1. 10. → ve 3. čtvrtletí nic
    expect(q3.items.find((i) => i.supplierId === supB)?.jobsCount ?? 0).toBe(0);
  });

  it("uzavřený kvartál je zmrazený — pozdější změna nákupu ani procenta ho nezmění", async () => {
    const { loadSettings, loadQuarters } = await import("./supplier-rebates");
    const { error } = await db.from("supplier_rebate_periods").insert({
      supplier_id: supA, year: 2026, quarter: 3, percent: 2.5, base: "nakup", jobs_count: 1, base_amount: 25000, rebate_amount: 625,
      lines: [{ jobId: jobs.paidQ3, jobNumber: `${TAG}-paidQ3`, jobTitle: null, customerName: null, invoiceNumber: null, paidOn: "2026-09-30", source: "objednavky", baseAmount: 25000, rebate: 625 }],
    });
    expect(error).toBeNull();
    await db.from("supplier_rebates").update({ percent: 10 }).eq("supplier_id", supA);
    const settings = (await loadSettings(db as never)).filter((s) => s.supplierId === supA);
    const [q4, q3] = await loadQuarters(db as never, [Q4, Q3], settings);
    expect(q3.items[0]).toMatchObject({ closed: true, percent: 2.5, rebateAmount: 625, jobsCount: 1 });
    expect(q4.items[0]).toMatchObject({ closed: false, percent: 10, rebateAmount: 4500 });
    // stejný dodavatel a kvartál podruhé uzavřít nejde
    const dup = await db.from("supplier_rebate_periods").insert({ supplier_id: supA, year: 2026, quarter: 3, percent: 1, base: "nakup" });
    expect(dup.error).not.toBeNull();
  });

  it("RLS: čte majitel a vyjmenovaný uživatel, plný přístup sám nestačí; zapsat nesmí nikdo", async () => {
    const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
    const read = async (email: string) => {
      const { data: prof } = await db.from("profiles").select("id").eq("email", email).single();
      const body = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: (prof as { id: string }).id, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 600 })}`;
      const token = `${body}.${createHmac("sha256", env.SUPABASE_JWT_SECRET).update(body).digest("base64url")}`;
      const c = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } },
      });
      const { data } = await c.from("supplier_rebates").select("id").in("supplier_id", [supA, supB]);
      const p = await c.from("supplier_rebate_periods").select("id").eq("supplier_id", supA);
      const w = await c.from("supplier_rebates").update({ percent: 99 }).eq("supplier_id", supB).select("id");
      return { rows: (data ?? []).length, periods: (p.data ?? []).length, written: (w.data ?? []).length };
    };
    expect(await read("admin@local.test")).toEqual({ rows: 2, periods: 1, written: 0 });
    expect(await read("vit.volny@mnastrojarna.cz")).toEqual({ rows: 2, periods: 1, written: 0 });
    expect(await read("dominik.sponer@mnastrojarna.cz")).toEqual({ rows: 0, periods: 0, written: 0 });
    expect(await read("obchod@local.test")).toEqual({ rows: 0, periods: 0, written: 0 });
  });
});
