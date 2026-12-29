/** Q26-12: úhlová kóta 2D výkresu se stylem ISO-25 (DIMADEC 0) nesmí mlčky ukázat 22,5° jako „23°“. */
import { describe, expect, it } from "vitest";
import "../draft/index";
import { applyDraftText } from "../draft/agent";
import { emptyDraftDoc } from "../draft/doc";
import { angleRounding, iso25Style, type DimStyleVars } from "../draft/annot/dimstyle";
import { dimMeasuredText } from "../draft/annot/kinds-annot";
import type { DDimension } from "../draft/annot/types";
import type { DraftModel } from "../draft/model";
import { isCode } from "../engine/codes";

const run = (doc: ReturnType<typeof emptyDraftDoc>, text: string) => applyDraftText(doc, text);
// dvě úsečky svírající 22,5° a úhlová kóta mezi nimi
const USECKY = "čára 0,0 100,0; čára 0,0 92.38795325,38.26834324";

describe("Q26-12 úhel ve 2D", () => {
  it("angleRounding: 22,5° při DIMADEC 0 → zobrazeno 23°, stačí 1 místo; 45° a 22,5° při DIMADEC 1 bez nálezu", () => {
    const st = iso25Style() as DimStyleVars;
    expect(angleRounding(22.5, st)).toEqual({ shown: "23°", exact: "22,5°", dec: 1 });
    expect(angleRounding(45, st)).toBeNull();
    expect(angleRounding(45.0000004, st)).toBeNull();
    expect(angleRounding(22.5, { ...st, dimadec: 1 })).toBeNull();
    expect(angleRounding(22.25, { ...st, dimadec: 1 })?.dec).toBe(2);
  });
  it("kóta 22,5°: ⚠ draft.dim-angle-rounded s platným příkazem opravy; po opravě kóta ukazuje 22,5°", async () => {
    const a = await run(emptyDraftDoc("Uhel"), `${USECKY}; kóta-úhlová e1 e2 60,12`);
    const i = a.log.findIndex((l) => l.startsWith("⚠") && /zaokrouhleně jako „23°“/.test(l));
    expect(i, a.log.join("\n")).toBeGreaterThanOrEqual(0);
    expect(a.logCode?.[i]).toBe("draft.dim-angle-rounded");
    expect(isCode("draft.dim-angle-rounded")).toBe(true);
    const fix = /nastavit (e\d+) dimadec (\d)/.exec(a.log[i])!;
    expect(fix).toBeTruthy();
    // rada z hlášky je platný příkaz a kóta pak nese skutečnou hodnotu
    const b = await run(a.doc, `nastavit ${fix[1]} dimadec ${fix[2]}`);
    expect(b.log.filter((l) => /^[✗⚠]/.test(l)), b.log.join("\n")).toEqual([]);
    const model = b.doc.draft as DraftModel;
    const dim = model.entities.find((e) => e.id === fix[1]) as DDimension;
    expect(dimMeasuredText(dim, { model })).toBe("22,5°");
    const c = await run(emptyDraftDoc("Uhel2"), `${USECKY}; kótovací-styl upravit ISO-25 dimadec 1; kóta-úhlová e1 e2 60,12`);
    expect(c.log.filter((l) => /^[✗⚠]/.test(l)), c.log.join("\n")).toEqual([]);
    expect(c.log.join("\n")).toMatch(/22,5°/);
    // úhel, který se zobrazí přesně (45°), varování nedává
    const d = await run(emptyDraftDoc("Uhel3"), "čára 0,0 100,0; čára 0,0 70,70; kóta-úhlová e1 e2 60,25");
    expect(d.log.filter((l) => /^[✗⚠]/.test(l)), d.log.join("\n")).toEqual([]);
  });
  it("engine: řádek `2d kóta-úhlová …` dá ⚠ s kódem draft.dim-angle-rounded, ne msg.warn", async () => {
    const { runReal } = await import("./real-run");
    const r = await runReal(`2d nový Uhel\n2d ${USECKY}\n2d kóta-úhlová e1 e2 60,12`);
    const w = r.entries.filter((e) => e.level === "warn");
    expect(w.map((e) => [e.line, e.code])).toEqual([[3, "draft.dim-angle-rounded"]]);
    expect(w[0].text).toMatch(/nastavit e3 dimadec 1/);
  }, 120_000);
});
