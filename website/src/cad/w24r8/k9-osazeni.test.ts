/**
 * Vlna 24, kolo 8, stopa k9 – RES-INT4-OSAZENI: kvádr na kvádru („deska s osazením“). Chytré kóty (výchozí list, bez
 * dokótovat) dávají velikosti i polohu osazení. Dřív osazení SOUMĚRNÉ k dílu (střed osazení = střed desky v X a/nebo Y)
 * nedostalo ani kótu polohy, ani osu souměrnosti – boxDims polohu souměrného kvádru přeskočil – a R8 hlásil ✗ „poloha
 * plochy … X 30 / Y 15“. Teď souměrný směr nese osa souměrnosti (ISO 129-1 – poloha je dána souměrností, R8 ji uznává
 * jako „osa souměrnosti“), nesouměrný směr kótu polohy od hrany. Výstupek vysunutý ze skici dostane i výšku (dřív
 * tloušťka desky jen pomocná „(10)“ a ✗ „poloha plochy … Z 10“). Neutrální deska 100 × 60 × 10, osazení 40 × 30 × 15.
 */
import { describe, expect, it } from "vitest";
import { runLines } from "../w24r6/vd2-harness";

const T = 300_000;
const notOk = (dc: { items: { status: string; label: string }[] }) => dc.items.filter((q) => q.status !== "ok").map((q) => `${q.label} ${(q as { why?: string }).why ?? ""}`);
const axes = (anns: readonly { type: string; auto?: unknown }[]) => anns.filter((a) => a.type === "centerline" && typeof a.auto === "string" && a.auto.startsWith("sym:"));
const plate = (name: string, boss: string[]) => [`nový díl "${name}"`, "kvádr 100 60 10", ...boss, "výkres A3", "výkres stav"];

describe("RES-INT4-OSAZENI – Chytré kóty dají velikosti i polohu osazení (výchozí list ✓ bez dokótovat)", () => {
  it("osazení souměrné v X i Y (X 30…70, Y 15…45): výchozí list ✓, poloha = dvě osy souměrnosti", async () => {
    const r = await runLines(plate("Deska s osazením S", ["kvádr 40 30 15 v 30 15 10"]));
    expect(r.txt).not.toMatch(/^✗/m);
    const s = (await r.sheet())!;
    expect(notOk(s.dc), notOk(s.dc).join(" | ")).toEqual([]);
    expect(s.dc.size.ok).toBe(s.dc.size.total);
    expect(s.dc.pos.ok).toBe(s.dc.pos.total);
    expect(s.dc.pos.total).toBeGreaterThanOrEqual(2);
    expect(axes(s.s.annotations).length).toBeGreaterThanOrEqual(2);
  }, T);

  it("osazení souměrné jen v X (X 30…70, Y 10…40): ✓ – v X osa souměrnosti, v Y kóta polohy 10", async () => {
    const r = await runLines(plate("Deska s osazením X", ["kvádr 40 30 15 v 30 10 10"]));
    expect(r.txt).not.toMatch(/^✗/m);
    const s = (await r.sheet())!;
    expect(notOk(s.dc), notOk(s.dc).join(" | ")).toEqual([]);
    expect(axes(s.s.annotations).length).toBeGreaterThanOrEqual(1);
    expect(r.txt).toMatch(/^\s*horní:.*\b10\b/m);
  }, T);

  it("osazení nesouměrné (X 20…60, Y 10…40) dál dostane kóty polohy a žádnou osu souměrnosti", async () => {
    const r = await runLines(plate("Deska s osazením N", ["kvádr 40 30 15 v 20 10 10"]));
    expect(r.txt).not.toMatch(/^✗/m);
    const s = (await r.sheet())!;
    expect(notOk(s.dc), notOk(s.dc).join(" | ")).toEqual([]);
    expect(axes(s.s.annotations)).toEqual([]);
  }, T);

  it("výstupek vysunutý ze skice (deska 10 + výstupek 12): Chytré kóty dají výšku výstupku 12, list ✓", async () => {
    const r = await runLines(['nový díl "Deska s výstupkem"', "kvádr 120 80 10", "skica XY odsazení 10: obdélník 40 30 v 40 35", "vysunout 12", "výkres A3 na šířku pohledy přední,horní", "výkres stav"]);
    expect(r.txt).not.toMatch(/^✗/m);
    expect(r.txt).toMatch(/^\s*přední:.*\b12\b.*\b22\b/m);
    const s = (await r.sheet())!;
    expect(notOk(s.dc), notOk(s.dc).join(" | ")).toEqual([]);
  }, T);

  it("pomocná (10) tloušťky desky výšku desky neurčí sama – když chybí výška výstupku, R8 ✗ jmenuje polohu plochy", async () => {
    // bez výšky výstupku (jen celková 22 a pomocná (10)) není poloha horní plochy desky určena → ✗ (žádná falešná zelená)
    const r = await runLines(['nový díl "Deska s výstupkem B"', "kvádr 120 80 10", "skica XY odsazení 10: obdélník 40 30 v 40 35", "vysunout 12", "výkres A3 na šířku pohledy přední,horní", "kótovat nic", "výkres kóta vodorovně pohled horní 0 0 120 0", "výkres kóta svisle pohled horní 0 0 0 80", "výkres kóta svisle pohled přední 0 0 0 22", "výkres kóta svisle pohled přední 120 0 120 10", "výkres upravit a4 pomocná=ano"]);
    const s = (await r.sheet())!;
    expect(notOk(s.dc).length).toBeGreaterThan(0);
  }, T);
});
