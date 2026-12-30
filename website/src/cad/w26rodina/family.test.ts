import { describe, expect, it } from "vitest";
import { defaultDrawingOptions } from "../drawing";
import { recordExport, issueSheet, sheetsChanged } from "../doc-outputs";
import { stampBasis } from "../drawing-recompute";
import type { AsmComponent, CadDoc, DrawingDoc } from "../types";
import { cardPath, familyCards, familyMembers, recordState, releaseOf, revisionFileName, updatePlan, type CardTab } from "./family";
import { DEFAULT_OPTIONS, sheetsSig } from "./sheet-sig";

const part = (name: string, h = 10): CadDoc => ({ app: "mnastrojarna-cad", version: 1, kind: "part", name, material: "ocel", features: [{ id: `f-${name}`, name: "Kvádr", type: "box", length: 40, width: 30, height: h } as never] }) as unknown as CadDoc;
const comp = (d: CadDoc, id: string): AsmComponent => ({ id, name: d.name, source: { kind: d.kind === "assembly" ? "asm" : "part", doc: d } as never, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } }) as AsmComponent;
const asm = (name: string, ...of: CadDoc[]): CadDoc => ({ ...part(name), kind: "assembly", features: [], components: of.map((d, i) => comp(d, `${name}-${i}`)) });
const sheet = (id = "s1"): DrawingDoc => ({ id, name: "List 1", options: {}, meta: {}, annotations: [] });
const withSheet = (d: CadDoc): CadDoc => ({ ...d, drawings: stampBasis(d, [sheet()]) });
const tab = (d: CadDoc, id = d.name): CardTab => ({ id, kind: d.kind as "part", title: d.name, docId: id, doc: d });
const by = (d: CadDoc, id: string) => familyMembers(d).find((m) => m.id === id)!;
const higher = (d: CadDoc): CadDoc => ({ ...d, features: d.features.map((f) => ({ ...f, height: 20 }) as never) });

describe("rodina souborů: členové a stavy", () => {
  it("pořadí je stálé a co neexistuje, je „není“", () => {
    expect(familyMembers(part("Deska")).map((m) => [m.id, m.state])).toEqual([["model", "current"], ["step", "none"], ["drawing", "none"], ["pdf", "none"], ["dxf", "none"]]);
  });
  it("změna modelu: STEP, výkres i PDF jsou neaktuální, dokud je člověk neaktualizuje (BD28-16)", () => {
    let d = withSheet(part("Deska"));
    d = recordExport(d, { what: "model", format: "step", file: "Deska.step" }).doc;
    d = recordExport(d, { what: "drawing", format: "pdf", file: "Deska_vykres.pdf", sheets: ["s1"] }).doc;
    expect([by(d, "step").state, by(d, "drawing").state, by(d, "pdf").state]).toEqual(["current", "current", "current"]);
    const n = higher(d);
    expect([by(n, "step").state, by(n, "drawing").state, by(n, "pdf").state]).toEqual(["stale", "stale", "stale"]);
    expect(by(n, "drawing").detail).toMatch(/starší revize \(List 1\)/);
    expect(familyMembers(n, { lost: ["80"] }).find((m) => m.id === "drawing")!.state).toBe("stale");
    expect(updatePlan(n)).toMatchObject({ sheets: 1, files: [{ release: "none" }, { release: "none" }], blocked: [] });
  });
  it("změna výkresu jde jen dolů: PDF zastará, model a STEP ne", () => {
    let d = withSheet(part("Deska"));
    d = recordExport(d, { what: "model", format: "step", file: "Deska.step" }).doc;
    d = recordExport(d, { what: "drawing", format: "pdf", file: "a.pdf", sheets: ["s1"] }).doc;
    const n: CadDoc = { ...d, drawings: d.drawings!.map((s) => ({ ...s, annotations: [{ id: "n", view: "sheet", type: "text", at: [1, 1], text: "Srazit hrany", size: 3.5 }] })) };
    expect([by(n, "step").state, by(n, "pdf").state]).toEqual(["current", "stale"]);
  });
  it("záznam bez otisku listů je „neověřeno“, ne „aktuální“", () => {
    const d = recordExport(withSheet(part("Deska")), { what: "drawing", format: "pdf", file: "a.pdf", sheets: ["s1"] }).doc;
    const old: CadDoc = { ...d, outputs: d.outputs!.map(({ sheetSig: _s, ...r }) => (void _s, r)) };
    expect(by(old, "pdf").state).toBe("unknown");
  });
  it("neúspěšný export je chyba a dřívější soubor zůstává; novější export ji zruší", () => {
    let d = recordExport(part("Deska"), { what: "model", format: "step", file: "Deska.step", at: "2026-01-01T10:00:00Z" }).doc;
    d = { ...d, exportFailures: [{ id: "x", format: "step", state: "error", error: "neplatné těleso", modelRev: "r·1", at: "2026-01-01T11:00:00Z" }] };
    expect(by(d, "step")).toMatchObject({ state: "error", rec: { file: "Deska.step" } });
    expect(by(recordExport(d, { what: "model", format: "step", file: "Deska.step", at: "2026-01-01T12:00:00Z" }).doc, "step").state).toBe("current");
  });
  it("soubor změněný jiným programem", () => {
    const d = recordExport(part("Deska"), { what: "model", format: "step", file: "Deska.step" }).doc;
    expect(familyMembers(d, { external: new Set([d.outputs![0].id]) })[1].state).toBe("external");
  });
});

describe("vydaný výkres se nepřepíše", () => {
  const issued = () => {
    const d = withSheet(part("Deska"));
    const i: CadDoc = { ...d, drawings: [issueSheet(d, d.drawings![0], { rev: "A" }).sheet] };
    return recordExport(i, { what: "drawing", format: "pdf", file: "Deska_vykres.pdf", sheets: ["s1"], rev: "A" }).doc;
  };
  it("po změně modelu čeká na novou revizi", () => {
    const n = higher(issued());
    expect(releaseOf(n, n.outputs![0])).toBe("revision");
    expect(recordState(n, n.outputs![0])).toBe("revision");
    expect(updatePlan(n)).toMatchObject({ files: [], blocked: [{ rec: { file: "Deska_vykres.pdf" } }] });
  });
  it("po vydání rev. B vznikne nový soubor vedle starého", () => {
    const n = higher(issued());
    const b: CadDoc = { ...n, drawings: [issueSheet(n, n.drawings![0], { rev: "B" }).sheet] };
    expect(updatePlan(b).files[0].release).toBe("newFile");
    expect(revisionFileName("Deska_vykres.pdf", "B")).toBe("Deska_vykres_revB.pdf");
    expect(revisionFileName("Deska_vykres_revB.pdf", "C")).toBe("Deska_vykres_revC.pdf");
  });
});

describe("otisk listu", () => {
  it("výchozí volby odpovídají modulu výkresu", () => expect(DEFAULT_OPTIONS).toEqual(defaultDrawingOptions));
  it("otevření výkresu (doplněné výchozí hodnoty, vygenerované kóty, datum) obsah nemění; volba, kóta a úprava ano", () => {
    const d = withSheet(part("Deska"));
    const s = d.drawings![0];
    const base = sheetsSig(d, ["s1"]);
    const put = (p: Partial<DrawingDoc>): CadDoc => ({ ...d, drawings: [{ ...s, ...p }] });
    const gen = { id: "g", view: "front", type: "dim", kind: "horizontal", a: [0, 0], b: [40, 0], offset: 8, auto: "len:x" } as never;
    expect(sheetsSig(put({ options: { ...defaultDrawingOptions, smartGen: "x" }, meta: { name: "Deska", date: "1. 1. 2026" }, annotations: [gen] }), ["s1"])).toBe(base);
    for (const p of [{ options: { sheet: "A3" } }, { options: { hidden: true } }, { options: { centerLines: false } }, { meta: { tolerance: "ISO 2768-mK" } }, { annotations: [{ ...(gen as object), tolerance: { t: "h7" } } as never] }, { annotations: [{ ...(gen as object), auto: undefined } as never] }]) expect(sheetsSig(put(p), ["s1"])).not.toBe(base);
    expect(sheetsChanged(d, { sheets: ["s1"], sheetSig: base })).toBe(false);
  });
});

describe("karty", () => {
  const a = part("Deska");
  const b = part("Čep");
  const solo = part("Klika");
  const sub1 = asm("Podsestava 1", a);
  const sub2 = asm("Podsestava 2", b, a);
  const root = asm("Lis", sub1, sub2);
  const tabs = [tab(solo), tab(a), tab(root), tab(sub2), tab(b), tab(sub1)];
  it("díly stojí za svou sestavou, nesouvisející samostatně, výkres nemá vlastní kartu", () => {
    const cards = familyCards([...tabs, { ...tab(a, "v"), kind: "drawing", srcTabId: "Deska" }]);
    expect(cards.map((c) => `${c.depth} ${c.title}`)).toEqual(["0 Klika", "0 Lis", "1 Podsestava 2", "2 Deska", "2 Čep", "1 Podsestava 1"]);
    expect(cards.find((c) => c.title === "Deska")).toMatchObject({ drawingTab: "v", usedIn: ["Podsestava 2", "Podsestava 1"] });
    expect(cardPath(cards, "Čep").map((c) => c.title)).toEqual(["Lis", "Podsestava 2", "Čep"]);
  });
  it("díl upravovaný přímo v sestavě drží kartu sestavy", () => {
    const cards = familyCards([{ ...tab(a, "t"), stack: [root] }]);
    expect(cards).toMatchObject([{ id: "t", title: "Lis", kind: "assembly" }]);
  });
  it("kruh v názvech nic neztratí", () => {
    const x = asm("X");
    const y = asm("Y", x);
    x.components = [comp(y, "k")];
    expect(familyCards([tab(x), tab(y)])).toHaveLength(2);
  });
});
