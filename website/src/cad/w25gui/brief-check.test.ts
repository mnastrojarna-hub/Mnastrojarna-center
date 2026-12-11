/**
 * Vlna 25 kolo 4 (A21): rozměr bez zadání / bez předlohy nesmí projít jako HOTOVO – čistá logika porovnání (bez jádra).
 */
import { describe, expect, it } from "vitest";
import { briefAllowsDiscretion, briefOfLine, briefVerdict, derivedSet, inBase, journalDims, numbersOf, parseBriefLine } from "./brief-check";
import { handoverState, type DimRow } from "../dim-source";

const T01 = "Talíř Ø120 × 12 (spodní plocha v Z = 0). Náboj Ø60 nad talířem, celková výška dílu 32. Středový otvor Ø40 skrz. 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90. Materiál: ocel 11 523.";

describe("A21: zadání a rozměry doplněné agentem", () => {
  it("zadání \"…\" cs/en/de; bez uvozovek = chyba s ukázkou; jiná hlava = null", () => {
    expect(parseBriefLine('zadání "Deska 80 × 50"')).toEqual({ op: "brief", text: "Deska 80 × 50" });
    expect(parseBriefLine("brief „Plate 80 x 50“")).toEqual({ op: "brief", text: "Plate 80 x 50" });
    expect(parseBriefLine('Vorgabe "Platte 80"')?.text).toBe("Platte 80");
    expect(() => parseBriefLine("zadání deska 80")).toThrow(/uvozovek/);
    expect(() => parseBriefLine('zadání ""')).toThrow(/uvozovek/);
    expect(parseBriefLine("kvádr 80 50 10")).toBeNull();
    expect(briefOfLine("zadání bez uvozovek")).toBeNull();
  });

  it("čísla zadání a odvozené rozměry: b, b/2, 2b, b1 ± b2, (b1 ± b2)/2, 360/n", () => {
    expect(numbersOf("Ø120 × 12, výška 32, 4× Ø10, Ra 3,2, M8, R5, F3, ISO 2768-mK, materiál: ocel 11 523")).toEqual([120, 12, 32, 4, 10, 3.2, 8, 5]);
    const set = derivedSet(numbersOf(T01));
    for (const v of [120, 60, 12, 32, 20, 40, 10, 90, 45, 4, 30, 0, 2, 15, 3]) expect(inBase(v, set), String(v)).toBe(true);
    for (const v of [57, 17, 2.5, 7, 523, 2768]) expect(inBase(v, set), String(v)).toBe(false);
    expect(inBase(90, derivedSet([4]))).toBe(true); // 360/4
  });

  it("„rozměry dle uvážení“ cs/en/de", () => {
    expect(briefAllowsDiscretion(["Kostka 50, ostatní rozměry dle uvážení"])).toBe(true);
    expect(briefAllowsDiscretion(["Dimensions at your discretion."])).toBe(true);
    expect(briefAllowsDiscretion(["Maße nach eigenem Ermessen"])).toBe(true);
    expect(briefAllowsDiscretion([T01])).toBe(false);
  });

  it("rozměry z deníku: jen geometrické příkazy, bez názvů v uvozovkách a bez nuly", async () => {
    const d = await journalDims(['zakázka začít model "Příruba 7"', `zadání "${T01}"`, "válec 120 12", "válec 60 20 v 0 0 12", "díra 10 skrz v 45 0", "materiál ČSN 11 523", "výkres A3", 'upravit "Díra 7" diameter=42', "zaoblit 2"]);
    expect(d).toEqual([
      { line: "válec 120 12", values: [120, 12] },
      { line: "válec 60 20 v 0 0 12", values: [60, 20, 12] },
      { line: "díra 10 skrz v 45 0", values: [10, 45] },
      { line: 'upravit "Díra 7" diameter=42', values: [42] },
      { line: "zaoblit 2", values: [2] },
    ]);
  });

  it("počty kusů pole nejsou rozměry (pole 2 rozteč 90 … 2 rozteč 50, pole kruhové 4)", async () => {
    const m = await journalDims(["pole 2 rozteč 90 směr X 2 rozteč 50 směr Y", "pole kruhové 6 osa Z v 0 0 0", "díra 2.5 skrz v 3 4"]);
    expect(m.map((x) => x.values)).toEqual([[90, 50], [2.5, 3, 4]]);
  });

  it("pozitivní: T01 s plným zadáním – nic doplněno, K POTVRZENÍ jen když něco chybí", async () => {
    const model = await journalDims(["válec 120 12", "válec 60 20 v 0 0 12", "díra 40 skrz v 0 0", "díra 10 skrz v 45 0", "pole kruhové 4 osa Z v 0 0 0"]);
    const v = briefVerdict({ briefs: [T01], sourceNums: [], model, drawing: [{ label: "Ø120 (a1)", value: 120 }, { label: "20 (a3)", value: 20 }, { label: "4× Ø10 (a6)", value: 10 }] });
    expect(v).toMatchObject({ brief: true, source: false, discretion: false, added: [], pending: 0, open: [] });
  });

  it("negativní: vymyšlený rozměr bez předlohy (zaoblení R7, kóta 57) = doplněno agentem → K POTVRZENÍ; „dle uvážení“ jen vypíše", async () => {
    const model = await journalDims(["válec 120 12", "zaoblit 7"]);
    const v = briefVerdict({ briefs: [T01], sourceNums: [], model, drawing: [{ label: "57 (a4)", value: 57 }] });
    expect(v.added.map((x) => x.label)).toEqual(["7", "57 (a4)"]);
    expect(v.pending).toBe(2);
    expect(v.open[0]).toMatch(/^K POTVRZENÍ \(A21\): doplněno agentem \(není v zadání\): 7 \(model\), 57 \(a4\)/);
    const free = briefVerdict({ briefs: [T01 + " Ostatní rozměry dle uvážení."], sourceNums: [], model, drawing: [] });
    expect(free).toMatchObject({ discretion: true, pending: 0, open: [] });
    expect(free.added).toHaveLength(1);
  });

  it("bez zadání i předlohy: nikdy HOTOVO (zadání nezapsáno); s předlohou: rozměr bez zdroje", () => {
    const none = briefVerdict({ briefs: [], sourceNums: [], model: [], drawing: [] });
    expect(none.pending).toBe(1);
    expect(none.open[0]).toMatch(/zadání nezapsáno/);
    const src = briefVerdict({ briefs: [], sourceNums: [120, 80, 20, 18], model: [{ line: "díra 7 skrz v 3 5", values: [7, 3, 5] }], drawing: [] });
    expect(src.source).toBe(true);
    expect(src.open[0]).toMatch(/rozměr bez zdroje \(není v předloze ani v zadání\): 7 \(model\), 3 \(model\), 5 \(model\)/);
  });

  it("stav předání: added > 0 = K POTVRZENÍ, nikdy HOTOVO; blokace má přednost", () => {
    const row: DimRow = { sheet: "s", sheetName: "List 1", ann: "a1", annId: "x", key: "s|x", label: "Ø120", value: 120, src: "model", status: "ok" };
    const base = { rows: [row], ref: { need: false, ok: true, why: "" }, open: [] as string[], errors: 0, solid: "valid" as const, detached: [] as string[] };
    expect(handoverState(base).state).toBe("hotovo");
    expect(handoverState({ ...base, added: 1 })).toMatchObject({ state: "k-potvrzeni", counts: { added: 1 } });
    expect(handoverState({ ...base, added: 1, open: ["K POTVRZENÍ (A21): doplněno agentem"] }).state).toBe("k-potvrzeni");
    expect(handoverState({ ...base, added: 1, errors: 1 }).state).toBe("blokovano");
  });
});
