/** MO28 (zkouška velké sestavy): strana díra / hřídel u popisu s odkazem a zápis charakteristik ISO 1101 podle normy. */
import { describe, expect, it } from "vitest";
import { gdtRowOf } from "../agent-drawing";
import { runReal, texts } from "../w26drobnosti/real-run";

const HRIDEL = 'nový díl "Hridel"\nmateriál ocel\nskica XZ: čára 0 20 0 60 10 60 10 40 60 40 60 60 70 60 70 20 uzavřít\nrotovat osa X\nvýkres auto\n';

describe("MO28 – tolerance", () => {
  it("krk Ø80 mezi dvěma přírubami je hřídel: k6 projde, H7 je záměna; vnitřní Ø40 zůstává díra", async () => {
    const ok = await runReal(`${HRIDEL}výkres tolerance Ø80 k6\nvýkres tolerance Ø40 H7\nvýkres stav`);
    expect(ok.entries.filter((e) => e.code === "drawing.fit-nonstandard").map((e) => e.text), texts(ok).join("\n")).toEqual([]);
    const bad = await runReal(`${HRIDEL}výkres tolerance Ø80 H7\nvýkres tolerance Ø40 k6\nvýkres stav`);
    const t = bad.entries.filter((e) => e.code === "drawing.fit-nonstandard").map((e) => e.text).join("\n");
    expect(t).toMatch(/Ø80 H7: pole H7 je pole díry, kóta je hřídel/);
    expect(t).toMatch(/Ø40 k6: pole k6 je pole hřídele, kóta je díra/);
  }, 120_000);

  it("dvouslovné názvy charakteristik a zóny CZ / SZ / UZ", () => {
    const g = (s: string) => gdtRowOf(s.split(" "), true);
    expect(g("profil čáry 0,1")).toEqual({ symbol: "line", value: "0,1" });
    expect(g("profil plochy 0,2 A B")).toEqual({ symbol: "prof", value: "0,2", datum: "A|B" });
    expect(g("celkové házení 0,03 A")).toEqual({ symbol: "truns", value: "0,03", datum: "A" });
    expect(g("kruhové házení 0,02 A-B")).toEqual({ symbol: "runout", value: "0,02", datum: "A-B" });
    expect(g("total runout 0,03 A")).toEqual({ symbol: "truns", value: "0,03", datum: "A" });
    expect(g("rovinnost 0,1 CZ")).toEqual({ symbol: "flat", value: "0,1 CZ" });
    expect(g("profil plochy 0,3 UZ 0,1 A")).toEqual({ symbol: "prof", value: "0,3 UZ0,1", datum: "A" });
    expect(g("profil 0,3 UZ-0,1 A B")).toEqual({ symbol: "prof", value: "0,3 UZ-0,1", datum: "A|B" });
    expect(() => g("kolmost 0,02 AB")).toThrow(/základna/);
  });
});
