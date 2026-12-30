/** Vlna 28 (AG28-07): hranice tarifu strojově – vypnuto = nikde nic, zapnuto = pravdivá pole a věta, čísla z tabulky tarifů. */
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BillingSnap } from "./api";

const now = vi.hoisted(() => ({ snap: { on: false, email: null, me: null, error: null } as unknown }));
vi.mock("./api", async (orig) => ({ ...(await orig<typeof import("./api")>()), billingSnap: () => now.snap }));

import type { DrawingMeta } from "../drawing";
import { setLang } from "../i18n";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { runScript } from "../engine/run";
import { testKit } from "../w26vykres/testkit";
import { runStructured } from "../w26gui/mcp-extra";
import { checkResult } from "../w27mcp/link";
import { layoutFromTemplate } from "../title-block";
import { titleRight } from "../w28razitko/right";
import { computeLimit, docLimit, planLimits, titleLimit } from "./limit";
import { checkLimit } from "./limit-check";

/** tarify tak, jak je zakládá databáze: kód, název, …, compute_minutes, …, own_sheet */
const SQL = fs.readFileSync(path.resolve(__dirname, "../../../../supabase-cad/migrations/20261228090000_cad_billing.sql"), "utf8");
const PLANS = [...SQL.matchAll(/^\s+\('([\w-]+)',\s*'([^']+)',([^)]*)\)/gm)].map((m) => {
  const v = m[3].split(",").map((x) => x.trim());
  return { code: m[1], name: m[2], compute_minutes: v[3] === "null" ? null : Number(v[3]), own_sheet: v[7] === "true" };
});
const plan = (code: string) => PLANS.find((p) => p.code === code)!;
const snap = (code: string | null, used = 0): BillingSnap => ({ on: true, email: code && "a@example.com", me: code && { plan: plan(code), compute_used: used }, error: null }) as never;
const OFF = { on: false, email: null, me: null, error: null } as BillingSnap;
const OWN = [{ layout: layoutFromTemplate("compact") } as Partial<DrawingMeta>];

beforeEach(() => void (now.snap = OFF));
afterEach(() => setLang("cs"));

describe("hranice tarifu", () => {
  it("tarify z migrace se přečetly", () => {
    expect(PLANS.map((p) => p.code)).toEqual(["zdarma", "firma", "vykon", "bez-omezeni"]);
    expect(SQL).toContain("p_minutes > cap then return false");
    expect(SQL).toMatch(/cap is null or u\.used \+ p_minutes <= cap/);
  });
  it("placená verze vypnutá: nic, ani když je razítko vlastní a výpočet velký", () => {
    expect(titleLimit(OWN, OFF)).toBeNull();
    expect(computeLimit(1440, OFF)).toBeNull();
  });
  it.each(["zdarma", "firma", "vykon", "bez-omezeni"])("razítko i minuty souhlasí s tarifem %s", (code) => {
    const p = plan(code);
    const t = titleLimit(OWN, snap(code));
    expect(t === null).toBe(p.own_sheet);
    expect(t === null).toBe(titleRight(snap(code)) === "own");
    if (t) expect(t).toMatchObject({ feature: "own_title_block", plan: p.name, limit: 0, actual: 1 });
    const cap = p.compute_minutes;
    if (cap === null) return expect(computeLimit(1440, snap(code, 1e6))).toBeNull();
    if (cap) expect(computeLimit(1, snap(code, cap - 1))).toBeNull(); // přesně na mezi projde, jako v databázi
    const c = computeLimit(2, snap(code, Math.max(0, cap - 1)))!;
    expect(c).toMatchObject({ feature: "server_compute", plan: p.name, limit: cap, actual: Math.max(0, cap - 1) + 2 });
    if (cap) expect(c.tell_user.replace(/\D+/g, " ").trim()).toBe(`${cap} ${cap - 1} 2`);
  });
  it("nepřihlášený = verze zdarma; když server neodpověděl nebo na listu nic vlastního není, nic se netvrdí", () => {
    expect(titleLimit(OWN, snap(null))).toMatchObject({ plan: null, limit: 0, actual: 1 });
    expect(computeLimit(5, snap(null))).toMatchObject({ plan: null, limit: 0, actual: 5 });
    const quiet = { on: true, email: "a@example.com", me: null, error: "server" } as never;
    expect([titleLimit(OWN, quiet), computeLimit(5, quiet), titleLimit([{}], snap("zdarma"))]).toEqual([null, null, null]);
    expect(docLimit({ drawings: [{ id: "a", meta: {} }, { id: "b", meta: OWN[0] }] }, ["a"])).toBeNull();
  });
  it("věta je ve třech jazycích, bez cen, nátlaku a pokynu přemlouvat", () => {
    now.snap = snap("zdarma");
    const seen = new Set<string>();
    for (const l of ["cs", "en", "de"] as const) {
      setLang(l);
      for (const s of [snap("zdarma"), snap(null), snap("firma", 600)])
        for (const x of [titleLimit(OWN, s), computeLimit(30, s)]) {
          if (!x) continue;
          seen.add(x.tell_user);
          expect(x.tell_user + x.paid).not.toMatch(/Kč|EUR|€|\d+\s*%|kupte|koupit|přejděte|upgrade|buy|now|jetzt|kaufen|doporuč|recommend|empfehl|!/i);
          expect(x.tell_user).toMatch(/\.$/);
          expect(checkLimit(JSON.parse(JSON.stringify(x)))).toEqual(x);
        }
    }
    expect(seen.size).toBe(15);
  });
  it("cizí údaje a cizí odkaz neprojdou", () => {
    const x = titleLimit(OWN, snap(null))!;
    for (const bad of [null, { ...x, url: "https://example.com/" }, { ...x, limit: "0" }, { ...x, feature: "x" }]) expect(checkLimit(bad)).toBeNull();
    const base = { v: 1, state: "done", at: 1 };
    expect(checkResult({ ...base, limits: [x, { ...x, url: "https://example.com/" }] })!.limits).toEqual([x]);
    expect(checkResult(base)).not.toHaveProperty("limits");
  });
});

describe("skutečný běh", async () => {
  const run = await testKit();
  const JOB = ['nový díl "Deska"', "kvádr 60 40 10", "materiál 1.0577", "výkres auto A4", "výkres vzhled-razítka začít compact", "výkres export pdf"];
  it("zapnuto a zdarma: strojový záznam s větou, v protokolu i ve výsledku nástroje jednou", async () => {
    now.snap = snap("zdarma");
    const x = await run(JOB);
    const e = x.r.entries.filter((q) => q.code === "plan.limit");
    expect(e.map((q) => q.level)).toEqual(["note"]);
    const one = titleLimit(OWN)!;
    expect(planLimits(x.r)).toEqual({ limits: [one] });
    expect(runStructured(x.r, null as never)).toMatchObject({ limits: [one] });
    expect(x.txt).toContain(one.tell_user);
  }, 120_000);
  it("razítko z dřívějška: hranici řekne sám výstup výkresu", async () => {
    const x = await run(JOB.slice(0, -1)); // vypnuto
    now.snap = snap(null);
    const host = { kernel: run.kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() } as unknown as EngineHost;
    for (const cmd of ["výkres export pdf", "výkres ověřit výstup"]) expect(planLimits(await runScript(x.ws, cmd, host)), cmd).toEqual({ limits: [titleLimit(OWN)] });
  }, 120_000);
  it("vypnuto nebo placený tarif: ani slovo, výsledek nemá pole navíc", async () => {
    for (const s of [OFF, snap("firma")]) {
      now.snap = s;
      const x = await run(JOB);
      expect(x.r.entries.some((q) => q.code === "plan.limit")).toBe(false);
      expect(x.txt).not.toMatch(/tarif|verze zdarma|placen/i);
      expect(planLimits(x.r)).toEqual({});
    }
  }, 120_000);
});
