/**
 * Vlna 24, kolo 3, stopa r – R15 (K14): přepočet výkresu po změně modelu – čisté funkce (cad/drawing-recompute.ts) a příkaz.
 */
import { describe, expect, it } from "vitest";
import { parseAgentText } from "./agent";
import { parseDrawing } from "./agent-drawing";
import type { ModelId } from "./doc-outputs";
import type { DimAnn, PlacedView } from "./drawing";
import { rebindDim } from "./drawing-dim-attach";
import { modelChanges, orphanDims, orphanText, outdatedLine, pendingOf, recomputeSheet, sheetOutdated, stampBasis } from "./drawing-recompute";
import type { DrawingDoc } from "./types";

const ID1: ModelId = { rev: "r·aaaaaa", sig: "s1", data: "d" };
const ID2: ModelId = { rev: "r·bbbbbb", sig: "s2", data: "d" };
/** pohled shora s kružnicí Ø12 (střed 15 15) a hranou 0…80 na ose X */
const VIEW: PlacedView = { key: "top", px: 50, py: 50, s: 1, x0: 0, y0: 0, w: 100, h: 60, ents: [{ t: "arc", c: [15, 15], r: 6, a0: 0, da: 2 * Math.PI }, { t: "line", a: [0, 0], b: [80, 0] }] };
const DIA = { id: "k1", view: "top", type: "dim", kind: "diameter", c: [15, 15], r: 4, ang: 30, offset: 12, tolerance: { kind: "fit", code: "H7" }, rev: "B", tolShow: "dev" } as unknown as DimAnn;
const EDGE = { id: "k2", view: "top", type: "dim", kind: "horizontal", a: [0, 0], b: [60, 0], offset: -9, edge: true, suffix: " ±0,1" } as unknown as DimAnn;
const GONE = { id: "k3", view: "top", type: "dim", kind: "diameter", c: [70, 40], r: 3, ang: 0, offset: 8 } as unknown as DimAnn;
const sheet = (annotations: DimAnn[], basis?: DrawingDoc["basis"]): DrawingDoc => ({ id: "s", name: "List 1", options: {}, meta: {}, annotations, ...(basis ? { basis } : {}) });

describe("R15 – razítko přepočtu a zastaralost listu", () => {
  it("nový list dostane razítko nynější revize; zastaralý = jiný otisk; bez razítka = neznámo (nezastaralý); 2D výkres nikdy", () => {
    const [s] = stampBasis({ kind: "part" }, [sheet([])], ID1);
    expect(s.basis).toEqual({ rev: "r·aaaaaa", sig: "s1" });
    const same = [s];
    expect(stampBasis({ kind: "part" }, same, ID2)).toBe(same); // list s razítkem se nepřerazítkuje
    expect(sheetOutdated({ kind: "part" }, s, ID1)).toBeNull();
    expect(sheetOutdated({ kind: "part" }, s, ID2)).toEqual({ from: "r·aaaaaa", to: "r·bbbbbb" });
    expect(sheetOutdated({ kind: "part" }, sheet([]), ID2)).toBeNull();
    expect(sheetOutdated({ kind: "draft" }, s, ID2)).toBeNull();
  });

  it("přepočet: kóta dostane novou hodnotu, tolerance / přípona / odsazení / revize zůstanou; osiřelá kóta zůstane; vydání beze změny", () => {
    const s0 = { ...sheet([DIA, EDGE, GONE], { rev: ID1.rev, sig: ID1.sig }), issued: { rev: "A", modelRev: ID1.rev, sig: ID1.sig, at: "2026-12-01T00:00:00Z" } };
    const p = pendingOf([VIEW], s0.annotations);
    expect(p.moved.map((x) => x.ann.id)).toEqual(["k1", "k2"]);
    expect(p.orphans.map((x) => x.ann.id)).toEqual(["k3"]);
    const r = recomputeSheet(s0, [VIEW], ID2);
    expect(r.outdated).toEqual({ from: ID1.rev, to: ID2.rev });
    expect(r.changed).toBe(true);
    const [d, e, g] = r.sheet.annotations as unknown as Record<string, unknown>[];
    expect(d).toMatchObject({ id: "k1", r: 6, c: [15, 15], ang: 30, offset: 12, tolerance: { kind: "fit", code: "H7" }, rev: "B", tolShow: "dev" });
    expect(e).toMatchObject({ id: "k2", a: [0, 0], b: [80, 0], offset: -9, suffix: " ±0,1", edge: true });
    expect(g).toBe(GONE); // osiřelá kóta se nesmaže ani nezmění
    expect(r.sheet.basis).toMatchObject({ rev: ID2.rev, sig: ID2.sig, views: { top: [100, 60, expect.any(Number)] } }); // MG27-17: i obrysy pohledů
    expect(r.sheet.issued).toEqual(s0.issued); // R15d: vydání se přepočtem nepřepisuje
    expect(r.settled.map((x) => [x.was, x.now])).toEqual([[8, 12], [60, 80]]);
    expect(orphanDims([VIEW], r.sheet.annotations).map((x) => x.ann.id)).toEqual(["k3"]);
    expect(orphanText(r.orphans)).toMatch(/^osiřelé kóty \(1\): a3 Ø6 \(horní\) – .*výkres kóta … místo a3.*výkres smazat a3/);
    // druhý přepočet nic nemění (idempotentní)
    const r2 = recomputeSheet(r.sheet, [VIEW], ID2);
    expect(r2.changed).toBe(false);
    expect(r2.sheet).toBe(r.sheet);
  });

  it("řádek výkres stav: změna zasáhla kóty = ⚠ s radou; nezasáhla = informace", () => {
    const od = { from: ID1.rev, to: ID2.rev };
    const p = pendingOf([VIEW], [DIA]);
    expect(outdatedLine({ name: "List 1" }, od, p)).toMatch(/^⚠ Přepočet: model se změnil – list „List 1“ je spočítaný z modelu r·aaaaaa, model je teď r·bbbbbb: kóty mají novou hodnotu \(a1 Ø8 H7 → Ø12 H7\) – přepočítejte výkres \(výkres přepočítat\)/);
    expect(outdatedLine({ name: "List 1" }, od, { moved: [], orphans: [] })).toMatch(/^Přepočet: list spočítaný z modelu r·aaaaaa, model je teď r·bbbbbb – změna modelu ruční kóty listu nezasáhla/);
  });

  it("připojit jinam (rebindDim) zachová i strukturovanou toleranci", () => {
    const fresh = { id: "x", view: "top", type: "dim", kind: "diameter", c: [40, 20], r: 5, ang: 45, offset: 8 } as unknown as DimAnn;
    expect(rebindDim(DIA, fresh)).toMatchObject({ id: "k1", c: [40, 20], r: 5, tolerance: { kind: "fit", code: "H7" } });
  });

  it("událost „model se změnil“ (K13): posluchač dostane revize, odhlášení funguje, chyba posluchače aplikaci neshodí", () => {
    const got: string[] = [];
    const off = modelChanges.on((e) => got.push(`${e.from}>${e.to}`));
    const bad = modelChanges.on(() => {
      throw new Error("x");
    });
    modelChanges.emit({ from: ID1.rev, to: ID2.rev, sig: ID2.sig });
    off();
    bad();
    modelChanges.emit({ from: ID2.rev, to: ID1.rev, sig: ID1.sig });
    expect(got).toEqual(["r·aaaaaa>r·bbbbbb"]);
  });

  it("příkaz: výkres přepočítat [vše] (cs / en / de) a výkres kóta … místo aN", () => {
    expect(parseDrawing(["přepočítat"])).toEqual({ k: "recompute" });
    expect(parseDrawing(["přepočítat", "vše"])).toEqual({ k: "recompute", all: true });
    expect(parseDrawing(["recompute", "all"])).toEqual({ k: "recompute", all: true });
    expect(parseDrawing(["aktualisieren"])).toEqual({ k: "recompute" });
    expect(() => parseDrawing(["přepočítat", "list"])).toThrow(/výkres přepočítat \[vše\]/);
    const t = "kóta průměr pohled horní střed 85 45 místo a4".split(" ");
    expect(parseDrawing(t)).toMatchObject({ k: "mdim", replace: "a4", dim: { kind: "diameter", c: [85, 45] } });
    // celé řádky z nápovědy CLI / taháku (cs / en / de) se přečtou bez chyby
    for (const line of ["výkres přepočítat", "drawing recompute all", "zeichnung aktualisieren alle", "drawing dim diameter view top center 85 45 replace a4", "zeichnung maß durchmesser ansicht oben mitte 85 45 statt a4"]) {
      const p = parseAgentText(line);
      expect(p.errors, line).toEqual([]);
      expect(p.ops[0], line).toMatchObject({ k: "drawingCmd" });
      expect(JSON.stringify(p.ops[0]), line).toMatch(/"k":"(recompute|mdim)"/);
    }
  });
});
