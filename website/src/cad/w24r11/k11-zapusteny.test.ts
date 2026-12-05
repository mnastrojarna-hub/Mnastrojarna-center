/**
 * Vlna 24, kolo 11, stopa k11 – RES9-ZAPUSTENY: kvádr osazení zapuštěný do desky (spodní stěna kvádru leží uvnitř desky).
 * Výrobně tvar určuje VIDITELNÁ výška kvádru nad deskou (poloha jeho horní plochy), ne rozměr nástroje – spodní stěna kvádru
 * ve výsledném tělese není. Dřív Chytré kóty hlásily „rozměr 15 (Z) není v žádném pohledu vidět – kótujte ručně“ a R8 chtěl
 * „15 (Kvádr 2)“, takže výchozí list byl ✗ a dokótovat by doplnil kótu, kterou na díle nejde změřit. Teď R8 i Chytré kóty
 * berou viditelnou část kvádru (od plochy, ze které vystupuje, k jeho čelu). Neutrální deska 100 × 60 × 10.
 */
import { describe, expect, it } from "vitest";
import { runLines } from "../w24r6/vd2-harness";

const T = 300_000;
type Item = { id: string; status: string; label: string; value: number; span?: [number, number]; why?: string };
const notOk = (dc: { items: Item[] }) => dc.items.filter((q) => q.status !== "ok").map((q) => `${q.label} ${q.why ?? ""}`);
const plate = (name: string, box: string, tail: string[] = []) => [`nový díl "${name}"`, "kvádr 100 60 10", box, "výkres A3", ...tail, "výkres stav"];
const boxZ = (dc: { items: Item[] }) => dc.items.find((q) => /^box:.+:2$/.test(q.id) && !/Kvádr 1/.test(q.label) && q.span && q.span[1] > 10.5);

describe("RES9-ZAPUSTENY – zapuštěný kvádr: R8 chce viditelnou výšku, výchozí list ✓", () => {
  it("kvádr 40×30×15 s dnem v Z 5 (5 mm v desce, 10 mm nad ní): výchozí list ✓, výška nad deskou 10 na listu", async () => {
    const r = await runLines(plate("Deska zapuštěná", "kvádr 40 30 15 v 30 15 5"));
    expect(r.txt).not.toMatch(/^✗/m);
    expect(r.txt).not.toMatch(/není v žádném pohledu vidět/);
    const s = (await r.sheet())!;
    expect(notOk(s.dc), notOk(s.dc).join(" | ")).toEqual([]);
    expect(s.dc.size.ok).toBe(s.dc.size.total);
    expect(s.dc.pos.ok).toBe(s.dc.pos.total);
    // položka R8 kvádru ve směru Z je viditelná část Z 10…20 (10), ne rozměr nástroje 15
    const q = boxZ(s.dc);
    expect(q?.value).toBeCloseTo(10, 6);
    expect(q?.span).toEqual([10, 20]);
    expect(s.dc.items.some((x) => /^box:/.test(x.id) && Math.abs(x.value - 15) < 1e-6)).toBe(false);
    // přední pohled: výška nad deskou 10 jako určující kóta (bez závorky) vedle celkové 20
    expect(r.txt).toMatch(/^\s*přední:.*(?<!\()\b10\b(?!\)).*\b20\b/m);
  }, T);

  it("kvádr zadaný středem (Z 2,5…17,5): viditelná výška 7,5, výchozí list ✓", async () => {
    const r = await runLines(plate("Deska zapuštěná S", "kvádr 40 30 15 střed v 50 30 10"));
    expect(r.txt).not.toMatch(/^✗/m);
    const s = (await r.sheet())!;
    expect(notOk(s.dc), notOk(s.dc).join(" | ")).toEqual([]);
    expect(boxZ(s.dc)?.value).toBeCloseTo(7.5, 6);
    expect(r.txt).toMatch(/^\s*přední:.*\b7,5\b/m);
  }, T);

  it("bez výšky nad deskou R8 ✗ jmenuje viditelnou část (10), kóta 15 přes nástroj ji nesplní; dokótovat doplní ✓", async () => {
    const base = ['nový díl "Deska zapuštěná K"', "kvádr 100 60 10", "kvádr 40 30 15 v 30 15 5", "výkres A3", "kótovat nic", "výkres kóta vodorovně pohled horní 0 0 100 0", "výkres kóta svisle pohled horní 0 0 0 60", "výkres kóta svisle pohled přední 0 0 0 20", "výkres kóta vodorovně pohled horní 30 15 70 15", "výkres kóta svisle pohled horní 70 15 70 45"];
    const r = await runLines([...base, "výkres kóta svisle pohled přední 30 5 30 20", "výkres stav"]);
    const s = (await r.sheet())!;
    const miss = notOk(s.dc);
    expect(miss.some((m) => /^10 \(viditelná část\)/.test(m)), miss.join(" | ")).toBe(true);
    expect(miss.some((m) => /^15\b/.test(m)), miss.join(" | ")).toBe(false);
    const r2 = await runLines([...base, "výkres dokótovat", "výkres stav"]);
    expect(r2.txt).not.toMatch(/^✗/m);
    const s2 = (await r2.sheet())!;
    expect(notOk(s2.dc), notOk(s2.dc).join(" | ")).toEqual([]);
  }, T);

  it("kvádr visící pod deskou (Z −5…5, horní stěna v desce): viditelná část Z −5…0 (5), výchozí list ✓", async () => {
    const r = await runLines(plate("Deska zapuštěná D", "kvádr 40 30 10 v 30 15 -5"));
    expect(r.txt).not.toMatch(/^✗/m);
    const s = (await r.sheet())!;
    expect(notOk(s.dc), notOk(s.dc).join(" | ")).toEqual([]);
    const q = s.dc.items.find((x) => /^box:.+:2$/.test(x.id) && x.span && x.span[0] < -1);
    expect(q?.span).toEqual([-5, 0]);
  }, T);

  it("kvádr položený na desku (dno = horní plocha desky) se nemění: výška 15 celá", async () => {
    const r = await runLines(plate("Deska s osazením", "kvádr 40 30 15 v 30 15 10"));
    expect(r.txt).not.toMatch(/^✗/m);
    const s = (await r.sheet())!;
    expect(notOk(s.dc), notOk(s.dc).join(" | ")).toEqual([]);
    expect(boxZ(s.dc)?.value).toBeCloseTo(15, 6);
  }, T);
});
