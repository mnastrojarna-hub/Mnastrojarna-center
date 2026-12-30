/** KT28-07: přidaná vazba posune předepjatou pružinu – změna polohy, délky a síly číslem a rozlišení nastavené polohy od rovnováhy. */
import { afterEach, describe, expect, it } from "vitest";
import { emptyDoc, type CadDoc } from "../types";
import { partComponent } from "../assembly";
import { setLang } from "../i18n";
import { fakeEnv, press, runLines } from "../w22/w22-motion-fixture";
import type { MoveReport } from "./move-report";

afterEach(() => setLang("cs"));

/** Rám (horní plocha Z 10), Přidržovač 100×100×8 v Z 30, Deska A spodní plochou v Z 67,5; pružina ⌀18 mezi nimi: L = 67,5 − 38 = 29,5 */
function withSpring(): CadDoc {
  const d = press({ holder: true });
  const part: CadDoc = { ...emptyDoc("Pružina"), kind: "part", features: [{ id: "p", name: "Pružina 1", type: "spring", radius: 9, pitch: 5, turns: 6, wire: 2, position: [0, 0, 1], axis: "Z", mode: "new" } as never] };
  return { ...d, components: [...d.components!, { ...partComponent(part, { position: [50, 50, 38] }), id: "pruzina" }] };
}
const Z = 'sestava vazba vzdálenost "Deska A" F1 "Rám" F2 hodnota 57,5 název "ZDVIH"';
const SPR = 'sestava pružina "Pružina" mezi "Přidržovač" F2 "Deska A" F1 volná 40 blok 14 tuhost 20';
const DOSED = 'sestava vazba mez vzdálenosti "Přidržovač" F1 "Rám" F2 min 0 max 500 název "Dosed"';
const rep = (codes: { code: string; data?: unknown }[]) => codes.filter((c) => c.code === "spring.moved").map((c) => c.data as MoveReport);

describe("KT28-07: změna vazby a předepjatá pružina", () => {
  it("nová pružina: volný díl v nastavené poloze mimo rovnováhu; přidaná mez ho posune o 20 mm a řekne délku i sílu před a po", async () => {
    const a = await runLines(withSpring(), fakeEnv(), Z, SPR);
    // přidržovač zatím nic nedrží: pružina ho odtlačí na volnou délku 40 mm
    expect(a.log.join("\n")).toMatch(/délka 29,5 mm[\s\S]*síla 210 N/);
    expect(a.log.join("\n")).toMatch(/„Pružina“ · nastavená poloha mimo rovnováhu – volný díl by pružina posunula na délku 40 mm \(0 N\)/);
    const env = fakeEnv();
    const b = await runLines(withSpring(), env, Z, SPR, 'sestava vazba mez vzdálenosti "Přidržovač" F1 "Rám" F2 min 15 max 500 název "Dosed"');
    // rovnováha: F(29,5) = 20·10,5 = 210 N → přidržovač klesne o 5 mm na doraz 15 mm nad rámem (Z 25), L = 34,5, F = 110 N
    const [r] = rep(b.codes);
    expect(r.moved).toHaveLength(1);
    expect(r.moved[0]).toMatchObject({ name: "Přidržovač", balance: true });
    expect(r.moved[0].by[2]).toBeCloseTo(-5, 3);
    expect(r.springs[0].length[0]).toBeCloseTo(29.5, 3);
    expect(r.springs[0].length[1]).toBeCloseTo(34.5, 3);
    expect(r.springs[0].force![0]).toBeCloseTo(210, 2);
    expect(r.springs[0].force![1]).toBeCloseTo(110, 1);
    expect(r.springs[0].hold).toEqual({ kind: "stop", at: ["„Dosed“"] });
    expect(b.last.log.join("\n")).toMatch(/změna polohy: „Přidržovač“ posun Z −5 mm/);
  });
  it("změna hodnoty vazby: délka drží vazby = nastavená poloha; bez změny pružiny žádný záznam", async () => {
    const hold = 'sestava vazba vzdálenost "Přidržovač" F1 "Rám" F2 hodnota 20 název "PŘEDPĚTÍ"';
    const a = await runLines(withSpring(), fakeEnv(), Z, SPR, hold, 'sestava vazba "ZDVIH" hodnota=52,5');
    const rs = rep(a.codes);
    expect(rs).toHaveLength(1);
    // Deska A o 5 mm níž: L 29,5 → 24,5, F 210 → 310 N
    expect(rs[0].springs[0].length).toEqual([29.5, 24.5]);
    expect(rs[0].springs[0].force).toEqual([210, 310]);
    expect(rs[0].springs[0].hold).toEqual({ kind: "set" });
    expect(rs[0].moved.map((m) => [m.name, m.by[2]])).toEqual([["Deska A", -5]]);
    const list = await runLines(a.doc, fakeEnv(), "sestava pružiny");
    expect(list.log.join("\n")).toMatch(/síla 310 N [\s\S]*nastavená poloha – délku drží vazby/);
  });
  it("díl mezi dvěma pružinami stojí v rovnováze, ne na dorazu", async () => {
    const d = withSpring();
    // druhá pružina pod přidržovačem: L = 30 − 10 = 20, L0 40 → rovnováha dělí 47,5 − 0 mm napůl: L1 = L2 = 24,75
    const low = { ...d.components![3], id: "p2", name: "Pružina 2", placement: { position: [50, 50, 10] as [number, number, number], rotation: [0, 0, 0] as [number, number, number] } };
    const a = await runLines({ ...d, components: [...d.components!, low] }, fakeEnv(), Z, SPR, 'sestava pružina "Pružina 2" mezi "Rám" F2 "Přidržovač" F1 volná 40 blok 14 tuhost 20', DOSED);
    const [r] = rep(a.codes);
    expect(r.springs.map((s) => s.hold.kind)).toEqual(["balance", "balance"]);
    for (const s of r.springs) expect(s.length[1]).toBeCloseTo(24.75, 2);
    setLang("en");
    expect((await runLines(a.doc, fakeEnv(), "assembly springs")).log.join("\n")).toMatch(/equilibrium – the part is free along the spring axis/);
  });
});
