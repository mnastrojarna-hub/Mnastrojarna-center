/**
 * Vlna 26, AU26-11 – kontrola vyrobitelnosti nad skutečným jádrem: špatné díly dají právě ten nález, který mají, a běžné
 * správné díly (30 dílů série + 20 dílů etalonu výkresů) nedají žádný. Celá cesta příkazu: skript → jádro → výpis.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { ETALON } from "../w26vykres/etalon";
import { SERIES } from "../w26vykres/serie";
import { testKit } from "../w26vykres/testkit";
import { checkDfm } from "./dfm-check";
import { BAD, GOOD } from "./dfm-samples";
import { reportLines } from "./dfm-text";
import { limitsOf } from "./dfm-types";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);

const check = async (model: string[], tech: (typeof BAD)[number]["tech"] = "auto") => {
  const t = await run(model);
  expect(t.errors.map((e) => e.text)).toEqual([]);
  const facts = await run.kernel.dfm(t.doc!);
  return checkDfm(t.doc!, facts, tech, limitsOf(null));
};

describe("špatné díly: právě očekávaný nález", () => {
  it.each(BAD.map((b) => [b.id, b] as const))("%s", async (_id, b) => {
    const r = await check(['nový díl "Vzorek"', ...b.model], b.tech);
    expect(r.checks.filter((c) => c.state === "found").map((c) => c.id)).toEqual(b.want);
    for (const f of r.findings) {
      expect(f.at, f.check).not.toBeNull();
      expect(f.faces.length, f.check).toBeGreaterThan(0);
    }
  }, 60000);
});

describe("neprůchozí díra (špička vrtáku)", () => {
  it("obrábění: kužel dna není neposouzená volná plocha", async () => {
    const r = await check(['nový díl "Vzorek"', "kvádr 100 60 30", "díra 8 hloubka 15 v 50 30"]);
    expect(r.findings).toEqual([]);
    expect(r.checks.filter((c) => c.state === "undetermined")).toEqual([]);
  }, 60000);
  it("drát: špičku vyříznout nejde", async () => {
    const r = await check(['nový díl "Vzorek"', "kvádr 100 60 30", "díra 8 hloubka 15 v 50 30"], "wire");
    expect(r.checks.find((c) => c.id === "wire.shape")?.state).toBe("found");
  }, 60000);
});

describe("správné díly: žádný planý poplach", () => {
  it.each(GOOD.map((b) => [b.id, b] as const))("%s", async (_id, b) => {
    expect((await check(['nový díl "Vzorek"', ...b.model], b.tech)).findings).toEqual([]);
  }, 60000);
  it("série 30 dílů a etalon výkresů: bez nálezu", async () => {
    const bad: string[] = [];
    let n = 0;
    for (const p of [...SERIES, ...ETALON]) {
      const t = await run(p.model);
      if (t.doc!.kind === "assembly") continue;
      n++;
      const r = checkDfm(t.doc!, await run.kernel.dfm(t.doc!), "auto", limitsOf(null));
      if (r.findings.length) bad.push(`${p.id}: ${reportLines(r, p.id).join(" | ")}`);
    }
    expect(bad).toEqual([]);
    expect(n).toBeGreaterThanOrEqual(49);
  }, 240000);
});

describe("příkaz vyrobitelnost", () => {
  it("výpis: co, kde, proč, návrh; strojová část; nic neblokuje a nemění model", async () => {
    const t = await run(['nový díl "Blok"', "kvádr 60 40 15", "díra 10 skrz v 5,8 20", "vyrobitelnost obrábění"]);
    expect(t.errors).toEqual([]);
    expect(t.r.entries.filter((e) => e.level === "warn")).toEqual([]);
    expect(t.txt).toContain("Díra Ø10 má do okraje jen 0,8 mm · F1, F7");
    expect(t.txt).toMatch(/proč: .*\n\s+návrh: /);
    const e = t.r.entries.find((x) => /tech=machining/.test(x.text))!;
    expect(e.text).toMatch(/findings=1/);
    expect(e.text).toMatch(/N1 hole\.edge faces=F1,F7 at=/);
    expect(t.doc!.features).toHaveLength(2);
  }, 60000);
  it("bez nálezu: „nic nenašla“ s výčtem kontrol, nikdy „vyrobitelné“", async () => {
    for (const tech of ["obrábění", "drát", "laser", "plech", "tisk"]) {
      const t = await run(['nový díl "Deska"', "kvádr 60 40 8", `vyrobitelnost ${tech}`]);
      expect(t.txt, tech).toContain("Kontrola nic nenašla");
      expect(t.txt).toContain("Kontrolovalo se:");
      expect(t.txt).not.toMatch(/(je|lze|jde) vyrobit|vyrobitelný|vyrobitelné|✓ vyrob/i);
    }
  }, 60000);
  it("neurčitelné se přizná: závit bez hloubky, volné plochy", async () => {
    const t = await run(['nový díl "Deska"', "kvádr 60 40 30", "díra závit M8 hloubka 16 v 20 20", "vyrobitelnost"]);
    expect(t.txt).toMatch(/Výběh závitů: neurčeno – Díra 1: není zadaná hloubka závitu/);
    expect(t.r.entries.find((x) => /tech=machining/.test(x.text))!.text).toMatch(/\? thread\.runout thread-depth:Díra_1/);
  }, 60000);
  it("mez v příkazu platí pro běh; meze se vypíší; plech se pozná sám", async () => {
    const t = await run(['nový díl "Blok"', "kvádr 60 40 40", "díra 6 skrz v 30 20", "vyrobitelnost holeDepth=5", "vyrobitelnost", "vyrobitelnost meze laser"]);
    expect(t.txt).toContain("Díra Ø6 hluboká 40 mm (6,7× průměr)");
    expect(t.txt).toContain("Kontrola nic nenašla");
    expect(t.txt).toMatch(/laserThick = 25 mm/);
    const s = await run(['nový díl "Kryt"', "skica XY: obdélník 120 80", "prvek sheet.base sketchId=$last t=1,5 r=1", "vyrobitelnost"]);
    expect(s.r.entries.some((e) => /tech=sheet auto=1/.test(e.text))).toBe(true);
  }, 60000);
  it("sestava: díl názvem; bez dílu srozumitelná chyba", async () => {
    const t = await run(['nový díl "Deska"', "kvádr 60 40 8", 'nová sestava "S"', 'vložit "Deska" ukotvit', 'vyrobitelnost díl "Deska"', "vyrobitelnost"]);
    expect(t.txt).toContain("Kontrola vyrobitelnosti „Deska“");
    expect(t.errors).toHaveLength(1);
    expect(t.errors[0].text).toContain('vyrobitelnost díl "Deska"');
  }, 60000);
  it("hodně ploch: kontrola to řekne, nezamrzne a nehlásí „nenašla“ u toho, co neměřila", async () => {
    const t = await run(['nový díl "Kolo"', "kolo čelní m 2 z 24 šířka 20 díra 20"]);
    const f = await run.kernel.dfm(t.doc!);
    const r = checkDfm(t.doc!, { ...f, why: "faces", edges: [], thin: [], sight: [] }, "machining", limitsOf(null));
    expect(r.checks.filter((c) => c.state === "clean").map((c) => c.id)).toEqual(["hole.deep", "hole.small"]);
    expect(r.checks.find((c) => c.id === "wall.thin")!.state).toBe("undetermined");
  }, 60000);
});
