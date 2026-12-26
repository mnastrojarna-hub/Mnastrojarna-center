/**
 * Vlna 24, kolo 4, stopa ux – U2 (výběr je jistý) ve 3D okně: pořadí a sloučení kandidátů pod kurzorem, cyklus Tab
 * s připnutím, husté místo pro lupu, text popisku. Skutečnou myš a klávesnici ověřuje e2e cad-w24r4-ux (krok u2).
 */
import { describe, expect, it } from "vitest";
import { CandCycle, candTip, isDense, mergeCands, type PickCand } from "./pick-cands";

const face = (index: number, front = true): PickCand => ({ item: { kind: "face", index }, front, desc: `Plocha F${index + 1}` });
const edge = (index: number): PickCand => ({ item: { kind: "edge", index }, front: true, desc: `Hrana E${index + 1}` });
const vtx = (index: number): PickCand => ({ item: { kind: "vertex", index, point: [0, 0, 0] }, front: true, desc: `Vrchol V${index + 1}` });

describe("U2 – kandidáti pod kurzorem (pick-cands)", () => {
  it("výchozí kandidát první, duplicity jen jednou", () => {
    const l = mergeCands(edge(3), [vtx(1), edge(3), face(0), face(5, false)]);
    expect(l.map((c) => c.desc)).toEqual(["Hrana E4", "Vrchol V2", "Plocha F1", "Plocha F6"]);
  });
  it("husté místo = aspoň 3 viditelní kandidáti (zakrytá plocha se nepočítá)", () => {
    expect(isDense([edge(0), face(0), face(1, false)])).toBe(false);
    expect(isDense([vtx(0), edge(0), edge(1), face(0)])).toBe(true);
  });
  it("Tab přepíná dokola, připnutý kandidát drží i po novém seznamu, klik ho vybere", () => {
    const c = new CandCycle();
    const list = mergeCands(face(0), [face(4, false), face(2, false)]);
    expect(c.update(list)?.desc).toBe("Plocha F1");
    expect(c.step(1)?.desc).toBe("Plocha F5");
    expect(c.step(1)?.desc).toBe("Plocha F3");
    expect(c.step(1)?.desc).toBe("Plocha F1");
    expect(c.step(-1)?.desc).toBe("Plocha F3");
    // drobný pohyb: stejný seznam v jiném pořadí – připnutá F3 zůstane
    const moved = mergeCands(face(0), [face(2, false), face(4, false)]);
    expect(c.update(moved)?.desc).toBe("Plocha F3");
    expect(c.choose(moved)?.desc).toBe("Plocha F3");
    // připnutý už pod kurzorem není → výchozí
    const away = mergeCands(face(7), []);
    expect(c.update(away)?.desc).toBe("Plocha F8");
    expect(c.pinned).toBeNull();
    expect(c.choose(away)?.desc).toBe("Plocha F8");
  });
  it("jeden kandidát: Tab nic nepřepne, popisek bez pořadí", () => {
    const c = new CandCycle();
    c.update([face(1)]);
    expect(c.step(1)).toBeNull();
    expect(candTip([face(1)], 0)).toBe("Plocha F2");
  });
  it("popisek ukáže pořadí a jak přepnout (myš / dotyk)", () => {
    const l = [edge(0), face(0)];
    expect(candTip(l, 1)).toBe("Plocha F1 (2/2) – Tab nebo Alt+kolečko = další");
    expect(candTip(l, 0, true)).toBe("Hrana E1 (1/2) – klepněte znovu = další");
  });
});
