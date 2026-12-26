import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { createHmac } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Slevy zákazníkům proti lokálnímu Supabase: sleva z celé hodnoty zakázky bez DPH, zakázka do kvartálu podle
 * dne zaplacení, jen vyfakturované a zaplacené, uzavření kvartálu = zmrazení, RLS (čte jen super admin
 * a vyjmenovaní). Spuštění:
 *   LOCAL_SUPABASE=1 npx vitest run src/lib/data/customer-rebates.integration.test.ts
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

describe.skipIf(!ENABLED)("slevy zákazníkům — data", () => {
  let db: SupabaseClient;
  let supA = "", supB = "";
  const jobs: Record<string, string> = {};

  async function ins<T = { id: string }>(table: string, row: Record<string, unknown>): Promise<T> {
    const { data, error } = await db.from(table).insert(row).select("*").single();
    if (error) throw new Error(`${table}: ${error.message}`);
    return data as T;
  }

  beforeAll(async () => {
    db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
    supA = (await ins("customers", { name: `${TAG} Alfa` })).id;
    supB = (await ins("customers", { name: `${TAG} Beta` })).id;
    const job = async (key: string, row: Record<string, unknown>) => {
      jobs[key] = (await ins("orders", { number: `${TAG}-${key}`, title: `Zakázka ${key}`, value: 100000, customer_id: supA, ...row })).id;
    };
    await job("paidQ4", { invoice_number: `FV-${TAG}-1`, paid_at: "2026-11-10", value: 80000 });
    await job("paidQ4b", { invoice_number: `FV-${TAG}-2`, paid_at: "2026-12-31", value: 20000.5 });
    await job("paidQ3", { invoice_number: `FV-${TAG}-3`, paid_at: "2026-09-30", value: 25000 });
    await job("unpaid", { invoice_number: `FV-${TAG}-4` });
    await job("notInvoiced", { paid_at: "2026-11-11" });
    await job("cancelled", { invoice_number: `FV-${TAG}-5`, paid_at: "2026-11-12", status: "zruseno" });
    await job("betaQ4", { invoice_number: `FV-${TAG}-6`, paid_at: "2026-10-02", customer_id: supB });
    await job("betaQ3", { invoice_number: `FV-${TAG}-7`, paid_at: "2026-09-29", customer_id: supB });
    await ins("customer_rebates", { customer_id: supA, percent: 2.5 });
    await ins("customer_rebates", { customer_id: supB, percent: 1, valid_from: "2026-10-01" });
  });

  afterAll(async () => {
    if (!db) return;
    await db.from("customer_rebate_periods").delete().in("customer_id", [supA, supB]);
    await db.from("customer_rebates").delete().in("customer_id", [supA, supB]);
    await db.from("orders").delete().in("id", Object.values(jobs));
    await db.from("customers").delete().in("id", [supA, supB]);
  });

  it("počítá jen vyfakturované a zaplacené zakázky z celé hodnoty, kvartál podle dne zaplacení", async () => {
    const { loadSettings, loadQuarters } = await import("./customer-rebates");
    const settings = (await loadSettings(db as never)).filter((s) => [supA, supB].includes(s.customerId));
    expect(settings).toHaveLength(2);
    const [q4, q3] = await loadQuarters(db as never, [Q4, Q3], settings);
    const a4 = q4.items.find((i) => i.customerId === supA)!;
    expect(a4.lines.map((l) => l.jobNumber)).toEqual([`${TAG}-paidQ4`, `${TAG}-paidQ4b`]);
    expect(a4.lines[0]).toMatchObject({ baseAmount: 80000, rebate: 2000 });
    expect(a4).toMatchObject({ jobsCount: 2, baseAmount: 100000.5, rebateAmount: 2500.01, closed: false });
    const b4 = q4.items.find((i) => i.customerId === supB)!;
    expect(b4).toMatchObject({ jobsCount: 1, baseAmount: 100000, rebateAmount: 1000 });
    const a3 = q3.items.find((i) => i.customerId === supA)!;
    expect(a3.lines.map((l) => l.jobNumber)).toEqual([`${TAG}-paidQ3`]);
    expect(a3.rebateAmount).toBe(625);
    // Beta platí až od 1. 10. → ve 3. čtvrtletí nic
    expect(q3.items.find((i) => i.customerId === supB)?.jobsCount ?? 0).toBe(0);
  });

  it("uzavřený kvartál je zmrazený — pozdější změna procenta ho nezmění", async () => {
    const { loadSettings, loadQuarters } = await import("./customer-rebates");
    const { error } = await db.from("customer_rebate_periods").insert({
      customer_id: supA, year: 2026, quarter: 3, percent: 2.5, jobs_count: 1, base_amount: 25000, rebate_amount: 625,
      lines: [{ jobId: jobs.paidQ3, jobNumber: `${TAG}-paidQ3`, jobTitle: null, invoiceNumber: null, paidOn: "2026-09-30", baseAmount: 25000, rebate: 625 }],
    });
    expect(error).toBeNull();
    await db.from("customer_rebates").update({ percent: 10 }).eq("customer_id", supA);
    const settings = (await loadSettings(db as never)).filter((s) => s.customerId === supA);
    const [q4, q3] = await loadQuarters(db as never, [Q4, Q3], settings);
    expect(q3.items[0]).toMatchObject({ closed: true, percent: 2.5, rebateAmount: 625, jobsCount: 1 });
    expect(q4.items[0]).toMatchObject({ closed: false, percent: 10, rebateAmount: 10000.05 });
    // stejný zákazník a kvartál podruhé uzavřít nejde
    const dup = await db.from("customer_rebate_periods").insert({ customer_id: supA, year: 2026, quarter: 3, percent: 1 });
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
      const { data } = await c.from("customer_rebates").select("id").in("customer_id", [supA, supB]);
      const p = await c.from("customer_rebate_periods").select("id").eq("customer_id", supA);
      const w = await c.from("customer_rebates").update({ percent: 99 }).eq("customer_id", supB).select("id");
      return { rows: (data ?? []).length, periods: (p.data ?? []).length, written: (w.data ?? []).length };
    };
    expect(await read("admin@local.test")).toEqual({ rows: 2, periods: 1, written: 0 });
    expect(await read("vit.volny@mnastrojarna.cz")).toEqual({ rows: 2, periods: 1, written: 0 });
    expect(await read("dominik.sponer@mnastrojarna.cz")).toEqual({ rows: 0, periods: 0, written: 0 });
    expect(await read("obchod@local.test")).toEqual({ rows: 0, periods: 0, written: 0 });
  });
});
