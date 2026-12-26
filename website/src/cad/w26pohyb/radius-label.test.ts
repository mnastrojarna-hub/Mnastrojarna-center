/** Vlna 26 N21-04: popisek „R6“ u oblouku R6,19 → ⚠ draft.radius-label (příkaz, úprava textu, 2d stav). */
import { describe, expect, it } from "vitest";
import "../draft/index";
import { applyDraftText } from "../draft/agent";
import { emptyDraftDoc } from "../draft/doc";
import { draftStatusText } from "../draft/status";
import { isCode } from "../engine/codes";
import { setLang } from "../i18n";
import { radiusMismatches, radiusOfLabel } from "./radius-label";

const run = (t: string, doc = emptyDraftDoc("R")) => applyDraftText(doc, t);
const warns = (log: string[]) => log.filter((l) => /^[✗⚠]/.test(l));

describe("N21-04 popisek poloměru proti oblouku", () => {
  it("čtení popisku: R, Ø, počet kusů, tolerance; co popisek poloměru není", () => {
    expect(radiusOfLabel("R6")).toMatchObject({ r: 6, label: "R6" });
    expect(radiusOfLabel("4× R6,5")?.r).toBe(6.5);
    expect(radiusOfLabel("Ø13 H7")?.r).toBe(6.5);
    expect(radiusOfLabel("Brousit")).toBeNull();
    expect(radiusOfLabel("Rz 6,3")).toBeNull();
  });
  it("kružnice R6,19 s odkazem R6 → ⚠ s vlastním kódem i ve stavu; R6,2, R6,19 a Ø12,38 jsou v pořádku", async () => {
    setLang("cs");
    const a = await run("kružnice 0,0 6.19; odkaz 6.19,0 20,10 \"R6\"");
    const w = warns(a.log);
    expect(w, a.log.join("\n")).toHaveLength(1);
    expect(w[0]).toMatch(/píše „R6“, ale e\d+ má R6,19/);
    expect(a.logCode?.[a.log.indexOf(w[0])]).toBe("draft.radius-label");
    expect(isCode("draft.radius-label")).toBe(true);
    expect(draftStatusText(a.doc.draft!)).toMatch(/Popisky poloměru mimo geometrii \(1\)/);
    for (const t of ["R6,2", "R6,19", "Ø12,38", "4× R6,19"]) expect(warns((await run(`kružnice 0,0 6.19; odkaz 6.19,0 20,10 "${t}"`)).log), t).toEqual([]);
    // hrana oblouku, ne popisek cizího místa: šipka mimo oblouk se neporovnává
    expect(warns((await run("kružnice 0,0 6.19; odkaz 30,0 40,10 \"R6\"")).log)).toEqual([]);
  });
  it("oblouk třemi body a oblouk uvnitř křivky; změna poloměru po odkazu varuje také, jednou", async () => {
    const a = await run("oblouk 6.19,0 4.377,4.377 0,6.19; odkaz 4.377,4.377 20,20 \"R6\"");
    expect(warns(a.log), a.log.join("\n")).toHaveLength(1);
    const b = await run("kružnice 0,0 6; odkaz 6,0 20,10 \"R6\"");
    expect(warns(b.log)).toEqual([]);
    const c = await run("nastavit e1 r 6.19", b.doc);
    expect(warns(c.log).length, c.log.join("\n")).toBe(1);
    expect(warns((await run("čára 50,50 60,60", c.doc)).log)).toEqual([]);
  });
});

describe("N21-04 popisek poloměru v blocích a z rozvržení", () => {
  const circle = (r: number) => ({ type: "circle", id: "c", layer: "0", c: [0, 0], r });
  const lead = (id: string, p: [number, number], text: string) => ({ type: "leader", id, layer: "0", pts: [p, [p[0] + 20, p[1] + 10]], text });
  const base = () => emptyDraftDoc("B").draft!;
  const ins = (o: object) => ({ type: "insert", id: "i1", layer: "0", block: "OKO", p: [100, 0], sx: 1, sy: 1, rot: 0, ...o });
  const found = (m: object) => radiusMismatches({ ...base(), ...m } as never).map((x) => x.id);

  it("odkaz v bloku, odkaz na oblouk vloženého bloku (i zrcadlený a zvětšený)", () => {
    const blocks = [{ name: "OKO", base: [0, 0], entities: [circle(6.19), lead("l1", [6.19, 0], "R6")] }];
    expect(found({ blocks })).toEqual(["l1"]);
    const clean = [{ name: "OKO", base: [0, 0], entities: [circle(6)] }];
    expect(found({ blocks: clean, entities: [ins({}), lead("l2", [106, 0], "R6")] })).toEqual([]);
    expect(found({ blocks: clean, entities: [ins({ sx: -2, sy: 2, rot: 30 }), lead("l3", [112, 0], "R6")] })).toEqual(["l3"]);
    expect(found({ blocks: clean, entities: [ins({ sx: -2, sy: 2, rot: 30 }), lead("l3", [112, 0], "R12")] })).toEqual([]);
    expect(found({ blocks: clean, entities: [ins({ sx: 2, sy: 1 }), lead("l4", [112, 0], "R6")] })).toEqual([]); // elipsa poloměr nemá
  });
  it("odkaz na papíře na oblouk modelu ve výřezu 1:2 – porovná se skutečný poloměr", () => {
    const vp = { type: "viewport", id: "v", layer: "0", c: [100, 100], w: 80, h: 80, viewCenter: [0, 0], scale: 0.5 };
    const layout = (text: string, p: [number, number]) => ({ entities: [circle(30.4)], layouts: [{ id: "L", name: "L", paper: { w: 210, h: 297 }, entities: [vp, lead("p1", p, text)] }] });
    expect(found(layout("R30", [115.2, 100]))).toEqual(["p1"]);
    expect(found(layout("R30,4", [115.2, 100]))).toEqual([]);
    expect(found(layout("R30", [160, 160]))).toEqual([]);
  });
});
