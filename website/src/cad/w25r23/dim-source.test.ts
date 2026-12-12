/** Přesnost a předání (vlna 25, R23 / R24) bez jádra: rozbor příkazů, souhlas, zakázané fráze, otazník, stav předání. */
import { describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { parseAgentText } from "../agent";
import { parseHandoverLine } from "../handover-parse";
import { consentOk, dimLegendLines, forbiddenPhrases, handoverState, markQ, pendingDims, qLabel, stampStepR23, withDimSource, type DimRow } from "../dim-source";
import { splitSuffix } from "../drawing-agent";
import type { CadDoc, DrawingAnnotation } from "../types";

setLang("cs");
const row = (status: DimRow["status"], src: DimRow["src"] = "model"): DimRow => ({ sheet: "s1", sheetName: "List 1", ann: "a1", annId: "x", key: "s1|x", label: "20", src, status });
const ref0 = { need: false, ok: true, why: "" };

describe("rozbor příkazů přesnosti a předání (cs / en / de)", () => {
  it("předat, překreslit, vymodelovat podle, výkres z modelu", () => {
    expect(parseHandoverLine("předat")).toEqual({ op: "deliver" });
    expect(parseHandoverLine('předat "odkaz, stav, souhrn"')).toEqual({ op: "deliver", msg: "odkaz, stav, souhrn" });
    expect(parseHandoverLine('deliver "x"')).toEqual({ op: "deliver", msg: "x" });
    expect(parseHandoverLine("übergeben")).toEqual({ op: "deliver" });
    expect(() => parseHandoverLine("předat hotovo")).toThrow(/do uvozovek/);
    expect(parseHandoverLine('překreslit "deska.dxf"')).toEqual({ op: "redraw", file: "deska.dxf", drawing: true });
    expect(parseHandoverLine('vymodelovat podle "deska.pdf"')).toEqual({ op: "redraw", file: "deska.pdf", drawing: false });
    expect(parseHandoverLine('model from "a.dxf"')).toEqual({ op: "redraw", file: "a.dxf", drawing: false });
    expect(parseHandoverLine('nachzeichnen "a.dxf"')).toEqual({ op: "redraw", file: "a.dxf", drawing: true });
    expect(() => parseHandoverLine("překreslit")).toThrow(/chybí soubor předlohy/);
    expect(parseHandoverLine("výkres z modelu")).toEqual({ op: "fromModel" });
    expect(parseHandoverLine("výkres z modelu A2 řez ne")).toEqual({ op: "fromModel", sheet: "A2", section: false });
    expect(parseHandoverLine("drawing from model section yes")).toEqual({ op: "fromModel", section: true });
    expect(parseHandoverLine("zeichnung aus modell A4")).toEqual({ op: "fromModel", sheet: "A4" });
    expect(() => parseHandoverLine("výkres z modelu barevně")).toThrow(/neznámé slovo/);
    // jiné příkazy nechá být
    expect(parseHandoverLine("výkres A3 pohledy přední")).toBeNull();
    expect(parseHandoverLine("model")).toBeNull();
  });

  it("kóta aN … a kóty zdroje", () => {
    expect(parseHandoverLine("kóty zdroje")).toEqual({ op: "dimsrc", cmd: { op: "show" } });
    expect(parseHandoverLine("kóta a3 zdroj")).toEqual({ op: "dimsrc", cmd: { op: "show", ann: "a3" } });
    expect(parseHandoverLine('kóta a2 odhad "souhlas: uživatel, 11. 12."')).toEqual({ op: "dimsrc", cmd: { op: "set", ann: "a2", src: "estimate", note: "souhlas: uživatel, 11. 12." } });
    expect(parseHandoverLine("kóta a4 doplní zákazník")).toEqual({ op: "dimsrc", cmd: { op: "set", ann: "a4", src: "customer", note: "" } });
    expect(parseHandoverLine('kóta a5 odvozeno "z P3 − P5"')).toMatchObject({ cmd: { src: "derived", note: "z P3 − P5" } });
    expect(parseHandoverLine('kóta a6 zadal uživatel "Novák, 11. 12."')).toMatchObject({ cmd: { src: "user" } });
    expect(parseHandoverLine('kóta a1 změna "50→45, kratší čep, zákazník"')).toEqual({ op: "dimsrc", cmd: { op: "set", ann: "a1", src: "change", note: "50→45, kratší čep, zákazník", from: 50, to: 45 } }); // kolo 7 (qr): důvod změny se ukládá doslova
    expect(parseHandoverLine("kóta a1 zrušit")).toEqual({ op: "dimsrc", cmd: { op: "clear", ann: "a1" } });
    expect(parseHandoverLine('dim a2 estimate "consent: user, now"')).toMatchObject({ cmd: { src: "estimate" } });
    expect(() => parseHandoverLine('kóta a1 změna "45, důvod"')).toThrow(/stará→nová, důvod, kdo/);
    expect(() => parseHandoverLine("kóta a1 odvozeno")).toThrow(/chybí výpočet/);
    expect(() => parseHandoverLine("kóta a1 hádám")).toThrow(/neznámý zdroj/);
  });

  it("parseAgentText: příkazy jdou do jedné obsluhy (handover) se stejným řádkem", () => {
    const p = parseAgentText('předat\npřekreslit "a.dxf"\nvýkres z modelu\nkóta a1 zrušit');
    expect(p.errors).toEqual([]);
    expect(p.ops.map((o) => o.k)).toEqual(["handover", "handover", "handover", "handover"]);
    expect(p.ops.map((o) => (o as { line: number }).line)).toEqual([1, 2, 3, 4]);
  });
});

describe("R23 / R24 pravidla", () => {
  it("souhlas s odhadem musí být zapsaný (kdo, kdy)", () => {
    expect(consentOk("")).toBe(false);
    expect(consentOk("odhad")).toBe(false);
    expect(consentOk("souhlas:")).toBe(false);
    expect(consentOk("souhlas: uživatel, 11. 12. 2026")).toBe(true);
    expect(consentOk("consent: user")).toBe(true);
    expect(consentOk("Zustimmung: Nutzer")).toBe(true);
  });

  it("zakázané fráze: žádost o kontrolu vždy, tvrzení jen bez zeleného protokolu", () => {
    expect(forbiddenPhrases("Hotovo, zkontrolujte si to", true).ask).toEqual(["zkontrolujte"]); // kolo 3: slovo žádosti celé (handover-ask.ts)
    expect(forbiddenPhrases("Please double-check the drawing", true).ask.length).toBe(1);
    expect(forbiddenPhrases("Bitte prüfen Sie die Zeichnung", true).ask.length).toBeGreaterThan(0);
    expect(forbiddenPhrases("Vše sedí", false).claim).toEqual(["vse sedi"]);
    expect(forbiddenPhrases("Vše sedí", true).claim).toEqual([]);
    expect(forbiddenPhrases("odkaz, stav K POTVRZENÍ, souhrn", false)).toEqual({ ask: [], claim: [] });
  });

  it("otazník patří k rozměru: dim do přípony, popis díry za číslo za Ø", () => {
    expect(qLabel("6× Ø10 skrz rovnoměrně")).toBe("6× Ø10? skrz rovnoměrně");
    expect(qLabel("20")).toBe("20?");
    expect(qLabel("4× M8 hloubka 12")).toBe("4× M8? hloubka 12");
    const dim = { id: "d1", type: "dim", view: "front", kind: "linear", p1: [0, 0], p2: [20, 0], offset: 8 } as unknown as DrawingAnnotation;
    const q = markQ(dim, true, splitSuffix) as { suffix?: string };
    expect(q.suffix).toBe("?");
    expect((markQ(q as unknown as DrawingAnnotation, false, splitSuffix) as { suffix?: string }).suffix).toBeUndefined();
    const co = { id: "c1", type: "callout", view: "top", at: [0, 0], lines: ["6× Ø10 skrz"] } as unknown as DrawingAnnotation;
    expect((markQ(co, true, splitSuffix) as { lines: string[] }).lines[0]).toBe("6× Ø10? skrz");
  });

  it("stav předání: odhad / chybí → K POTVRZENÍ, NEZDŮVODNĚNÁ / neshoda / odpojený list → BLOKOVÁNO, jinak HOTOVO", () => {
    const base = { ref: ref0, open: [], errors: 0, solid: "valid" as const, detached: [] };
    expect(handoverState({ ...base, rows: [row("ok")] }).state).toBe("hotovo");
    expect(handoverState({ ...base, rows: [row("ok"), row("estimate", "estimate")] })).toMatchObject({ state: "k-potvrzeni", counts: { estimate: 1, match: 1 } });
    expect(handoverState({ ...base, rows: [row("customer", "customer")] })).toMatchObject({ state: "k-potvrzeni", counts: { missing: 1 } });
    // otevřený bod K POTVRZENÍ sám předání neblokuje, jiný ano
    expect(handoverState({ ...base, rows: [row("estimate", "estimate")], open: ["K POTVRZENÍ (R23): 1 kót s „?“"] }).state).toBe("k-potvrzeni");
    expect(handoverState({ ...base, rows: [row("estimate", "estimate")], open: ["překryvy na listu: 1"] }).state).toBe("blokovano");
    expect(handoverState({ ...base, rows: [row("unjustified", null)] }).state).toBe("blokovano");
    expect(handoverState({ ...base, rows: [row("unmarked", "estimate")] }).state).toBe("blokovano");
    expect(handoverState({ ...base, rows: [row("ok")], detached: ["list odpojen"] }).state).toBe("blokovano");
    expect(handoverState({ ...base, rows: [row("ok")], solid: "invalid" }).state).toBe("blokovano");
    expect(handoverState({ ...base, rows: [row("ok")], errors: 1 }).state).toBe("blokovano");
    expect(handoverState({ ...base, rows: [row("ok")], ref: { need: true, ok: false, why: "bez protokolu" } }).state).toBe("blokovano");
    expect(handoverState({ ...base, rows: [row("ok"), row("change", "change")] })).toMatchObject({ state: "hotovo", counts: { change: 1 } });
  });

  it("kóty k potvrzení: legenda listu, počet pro hlavičku a upozornění v hlavičce STEP", () => {
    let doc = { app: "mnastrojarna-cad", version: 2, name: "X", features: [], drawings: [{ id: "s1", name: "List 1", options: {}, annotations: [] }] } as unknown as CadDoc;
    expect(dimLegendLines(doc, "s1")).toEqual([]);
    doc = withDimSource(doc, "s1|d1", { src: "estimate", note: "souhlas: u", label: "20?", at: "t" });
    doc = withDimSource(doc, "s1|c1", { src: "customer", note: "", label: "6× Ø10 skrz", at: "t" });
    doc = withDimSource(doc, "s1|d2", { src: "user", note: "Novák", label: "30", at: "t" });
    expect(pendingDims(doc)).toHaveLength(2);
    expect(dimLegendLines(doc, "s1").join(" ")).toBe("? = rozměr nedodán, nutno potvrdit · Kóty k potvrzení zákazníkem (2): 20? odhad · 6× Ø10? skrz dodá zákazník");
    const step = new TextEncoder().encode("ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('Open CASCADE Model'),'2;1');\nENDSEC;\n");
    expect(new TextDecoder().decode(stampStepR23(step, doc))).toMatch(/FILE_DESCRIPTION\(\('Open CASCADE Model','MNCAD R23 TO BE CONFIRMED: 2 dimension\(s\) marked \? \(estimate or supplied by customer\)'\),'2;1'\);/);
    expect(stampStepR23(step, withDimSource(withDimSource(doc, "s1|d1", null), "s1|c1", null))).toBe(step);
  });
});
