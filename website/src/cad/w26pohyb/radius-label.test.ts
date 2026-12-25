/** Vlna 26 N21-04: popisek „R6“ u oblouku R6,19 → ⚠ draft.radius-label (příkaz, úprava textu, 2d stav). */
import { describe, expect, it } from "vitest";
import "../draft/index";
import { applyDraftText } from "../draft/agent";
import { emptyDraftDoc } from "../draft/doc";
import { draftStatusText } from "../draft/status";
import { isCode } from "../engine/codes";
import { setLang } from "../i18n";
import { radiusOfLabel } from "./radius-label";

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
