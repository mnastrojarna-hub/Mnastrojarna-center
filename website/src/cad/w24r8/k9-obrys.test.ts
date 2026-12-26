/**
 * Vlna 24, kolo 8, stopa k9 – RES-Z8-OBRYS: obecný obrys kapsy / výřezu (lomená čára, úsečky a oblouky ve skice) Chytré
 * kóty dřív nekótovaly vůbec („obecný obrys skici … kótujte ručně“) a výchozí list zůstal ✗, dokud se nespustilo
 * dokótovat. Teď generalProfileDims kótuje vrcholy obrysu řetězem poloh od hrany dílu (délka, šířka i poloha stěn), poloměry
 * oblouků (`R…`) a hloubku (`↧`) – výchozí list je ✓. Elipsa / spline / mnohoúhelník se dál hlásí jako ruční.
 * Neutrální deska 120 × 80 × 20, obrysy v rovině horní plochy.
 */
import { describe, expect, it } from "vitest";
import { runLines } from "../w24r6/vd2-harness";

const T = 300_000;
const notOk = (dc: { items: { status: string; label: string }[] }) => dc.items.filter((q) => q.status !== "ok").map((q) => `${q.label} ${(q as { why?: string }).why ?? ""}`);
const sheetOf = (name: string, sk: string[], cut: string) => [`nový díl "${name}"`, "kvádr 120 80 20", ...sk, cut, "výkres A3 na šířku pohledy přední,horní", "výkres stav"];
const L = "skica XY odsazení 20: čára 20 20 70 20 70 40 50 40 50 55 20 55 uzavřít";

async function full(lines: string[]) {
  const r = await runLines(lines);
  const s = (await r.sheet())!;
  return { r, s, miss: notOk(s.dc) };
}

describe("RES-Z8-OBRYS – Chytré kóty kótují obecný obrys (výchozí list ✓ bez dokótovat)", () => {
  it("kapsa tvaru L (lomená čára) hloubky 8: ✓, ↧8 na listu, žádné „kótujte ručně“", async () => {
    const { r, s, miss } = await full(sheetOf("Deska L", [L], "vysunout 8 odebrat obráceně"));
    expect(miss, miss.join(" | ")).toEqual([]);
    expect(s.dc.size.ok).toBe(s.dc.size.total);
    expect(s.dc.pos.ok).toBe(s.dc.pos.total);
    expect(r.txt).not.toMatch(/^✗/m);
    expect(r.txt).not.toMatch(/obecný obrys skici|kótujte ručně/);
    expect(r.txt).toMatch(/^\s*horní:.*↧8/m);
  }, T);

  it("průchozí výřez tvaru L: ✓ (bez ↧)", async () => {
    const { r, miss } = await full(sheetOf("Deska L skrz", [L], "vysunout skrz odebrat obráceně"));
    expect(miss, miss.join(" | ")).toEqual([]);
    expect(r.txt).not.toMatch(/^\s*horní:.*↧/m);
  }, T);

  it("obrys s obloukem (D – úsečky + oblouk R15): ✓ a R15 na listu", async () => {
    const { r, miss } = await full(sheetOf("Deska D", ["skica XY odsazení 20", "čára 20 20 70 20", "oblouk 70 20 85 35 70 50", "čára 70 50 20 50 20 20"], "vysunout 8 odebrat obráceně"));
    expect(miss, miss.join(" | ")).toEqual([]);
    expect(r.txt).toMatch(/^\s*horní:.*R15/m);
  }, T);

  it("lichoběžník (šikmé stěny): ✓ – vrcholy polohami v obou směrech", async () => {
    const { miss } = await full(sheetOf("Deska lichoběžník", ["skica XY odsazení 20: čára 20 20 80 20 70 50 30 50 uzavřít"], "vysunout 8 odebrat obráceně"));
    expect(miss, miss.join(" | ")).toEqual([]);
  }, T);

  it("výstupek tvaru L na desce (přidání): ✓ – obrys i výška výstupku", async () => {
    const { r, miss } = await full(['nový díl "Deska výstupek L"', "kvádr 120 80 10", "skica XY odsazení 10: čára 20 20 70 20 70 40 50 40 50 55 20 55 uzavřít", "vysunout 12", "výkres A3 na šířku pohledy přední,horní", "výkres stav"]);
    expect(miss, miss.join(" | ")).toEqual([]);
    expect(r.txt).toMatch(/^\s*přední:.*\b12\b/m);
  }, T);
});
