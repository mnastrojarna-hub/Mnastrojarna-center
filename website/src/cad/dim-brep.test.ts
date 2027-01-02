/**
 * Vlna 24, kolo 3, stopa f – jednotkové testy jádra kontroly kót z tělesa (R8 / E2), přepisu textu (R13),
 * strukturované tolerance kóty (R13) a brány exportu listu agenta (K1-kódy).
 */
import { describe, expect, it } from "vitest";
import { brepRequirements, facesText } from "./dim-brep";
import { dimTextOverrides, type DimCompleteResult, type DimReq } from "./dim-complete";
import { dimTolDeviations, dimTolOf, fmtDimTol, parseDimTol } from "./dim-tol";
import { agentSheet, dimCheckIssues, dimsGate, missingData } from "./drawing-dimcheck";
import { stampOrigin } from "./drawing-notes-rules";
import type { PartGeom } from "./drawing-dims-geom";
import { CodedError } from "./engine/codes";
import type { DrawingAnnotation, DrawingDoc } from "./types";

/** blok 80 × 50 × 20, čtyři svislá zaoblení R5, kapsa X 30…70 / Z 12 (roviny), díra Ø10 v (40; 25) */
const BLOCK: PartGeom = {
  bbox: [[0, 0, 0], [80, 50, 20]],
  cyls: [
    // čtvrtválce zaoblení (sweep π/2)
    ...[[5, 5], [75, 5], [75, 45], [5, 45]].map(([x, y], i) => ({ dir: [0, 0, 1] as [number, number, number], p: [x, y, 0] as [number, number, number], r: 5, t0: 0, t1: 20, ext: true, area: (Math.PI / 2) * 5 * 20, face: 10 + i, sweep: Math.PI / 2 })),
    // díra Ø10 skrz
    { dir: [0, 0, 1], p: [40, 25, 0], r: 5, t0: 0, t1: 20, ext: false, area: 2 * Math.PI * 5 * 20, face: 20, sweep: 2 * Math.PI },
  ],
  cones: [],
  tori: [],
  planes: [
    { n: [1, 0, 0], c: [30, 25, 16], area: 160, face: 30, circles: [] },
    { n: [-1, 0, 0], c: [70, 25, 16], area: 160, face: 31, circles: [] },
    { n: [0, 0, 1], c: [50, 25, 12], area: 800, face: 32, circles: [] },
    { n: [0, 0, 1], c: [40, 25, 20], area: 3000, face: 0, circles: [] },
  ],
  otherArea: 0,
  faces: 33,
};
const hole: DimReq = { id: "hole:0", kind: "size", label: "Ø10 skrz", source: "Díra 1", dim: "dia", value: 10, holes: { n: 1, centers: [[40, 25, 20]], dir: [0, 0, -1] } as unknown as DimReq["holes"], status: "missing" } as DimReq;

describe("brepRequirements – položky z výsledného tělesa", () => {
  const { reqs } = brepRequirements(BLOCK, [hole], BLOCK.bbox, { fillet: new Map([[5, "Zaoblení 1"]]), chamfer: new Map() });
  it("zaoblení = jedna položka „4× R5“ s plochami a odkazem na entitu (ne podle čísla v historii)", () => {
    const r = reqs.find((q) => q.id.startsWith("brep:round:"))!;
    expect(r.label).toMatch(/^4× R5/);
    expect(r.source).toContain("Zaoblení 1");
    expect(r.entity?.t).toBe("round");
    expect(r.entity?.faces).toEqual([10, 11, 12, 13]);
    expect(r.source).toContain(facesText([10, 11, 12, 13]));
  });
  it("díra z historie se z tělesa nepožaduje znovu (Ø a R téže plochy = jedna kóta)", () => {
    expect(reqs.some((q) => q.entity?.faces.includes(20))).toBe(false);
  });
  it("polohy rovin kapsy (X 30, X 70, Z 12) – ne horní plocha na kraji dílu", () => {
    const planes = reqs.filter((q) => q.entity?.t === "plane");
    expect(planes.map((q) => [q.axis, q.value]).sort()).toEqual([[0, 30], [0, 70], [2, 12]]);
    expect(planes.every((q) => q.kind === "pos")).toBe(true);
    expect(planes.find((q) => q.value === 12)!.label).toMatch(/poloha plochy F33 – Z 12/);
  });
});

describe("odkud se navrhne poloha konce drážky", () => {
  type V = [number, number, number];
  const X: V = [1, 0, 0];
  const Z: V = [0, 0, 1];
  const part = (cyls: PartGeom["cyls"], planes: PartGeom["planes"], bbox: PartGeom["bbox"]): PartGeom => ({ bbox, cyls, cones: [], tori: [], planes, otherArea: 0, faces: 9 });
  const from = (g: PartGeom, value: number) => brepRequirements(g, [], g.bbox).reqs.find((q) => q.entity?.t === "plane" && q.value === value)!.from;
  it("drážka na hřídeli vedle příčné díry: od kraje dílu, ne od okraje díry", () => {
    const shaft = { dir: X, p: [0, 0, 0] as V, r: 20, t0: 0, t1: 100, ext: true, area: 12000, face: 0, sweep: 2 * Math.PI };
    // ústí díry na válci ubírá z pláště, proto není celý
    const bore = { dir: Z, p: [30, 0, 0] as V, r: 4, t0: 5, t1: 20, ext: false, area: 0.98 * 2 * Math.PI * 4 * 15, face: 1, sweep: 2 * Math.PI };
    const end = { n: [-1, 0, 0] as V, c: [25, 0, 17] as V, area: 40, face: 2, circles: [] };
    expect(from(part([shaft, bore], [end], [[0, -20, -20], [100, 20, 20]]), 25)).toBeUndefined();
  });
  it("dno drážky v náboji dál od protilehlé površky díry", () => {
    const bore = { dir: X, p: [0, 0, 0] as V, r: 10, t0: 0, t1: 20, ext: false, area: 0.9 * 2 * Math.PI * 10 * 20, face: 1, sweep: 2 * Math.PI };
    const floor = { n: [0, 0, -1] as V, c: [10, 0, 12.8] as V, area: 120, face: 2, circles: [] };
    expect(from(part([bore], [floor], [[0, -30, -30], [20, 30, 30]]), 12.8)).toBe(-10);
  });
});

describe("přerušený válec (zuby, drážkování) = průměr, ne n× R", () => {
  it("3 souosé úseky téhož poloměru → „Ø52“ s polohou osy; zaoblení s vlastními osami zůstávají „n× R“", () => {
    const seg = (i: number) => ({ dir: [0, 0, 1] as [number, number, number], p: [0, 0, 0] as [number, number, number], r: 26, t0: 0, t1: 20, ext: true, area: 0.2 * 26 * 20, face: i, sweep: 0.2 });
    const g: PartGeom = { bbox: [[-26, -26, 0], [26, 26, 20]], cyls: [seg(1), seg(2), seg(3)], cones: [], tori: [], planes: [], otherArea: 0, faces: 4 };
    const { reqs } = brepRequirements(g, [], g.bbox);
    expect(reqs.filter((q) => q.entity?.t === "round")).toEqual([]);
    const cyl = reqs.find((q) => q.entity?.t === "cyl")!;
    expect(cyl.label).toBe("Ø52");
    expect(cyl.entity?.faces).toEqual([1, 2, 3]);
  });
});

describe("R13 – přepis textu kóty, strukturovaná tolerance", () => {
  const dim = (o: Partial<Extract<DrawingAnnotation, { type: "dim"; kind: "horizontal" | "vertical" | "aligned" }>>): DrawingAnnotation => ({ id: "a1", view: "front", type: "dim", kind: "horizontal", a: [0, 0], b: [60, 0], offset: 10, ...o }) as DrawingAnnotation;
  it("text s číslem bez <> = přepis; <> nebo text bez čísla není přepis", () => {
    expect(dimTextOverrides(dim({ text: "60" }))).toBe(true);
    expect(dimTextOverrides(dim({ text: "Ø30 H7" }))).toBe(true);
    expect(dimTextOverrides(dim({ text: "<> H7" }))).toBe(false);
    expect(dimTextOverrides(dim({}))).toBe(false);
  });
  it("tolerance: pole kóty > přípona > přepsaný text; zdroj se vrací", () => {
    expect(dimTolOf(dim({ tolerance: { kind: "sym", v: 0.1 } }))).toEqual({ tol: { kind: "sym", v: 0.1 }, src: "field" });
    expect(dimTolOf(dim({ suffix: " H7" }))).toEqual({ tol: { kind: "fit", code: "H7" }, src: "suffix" });
    expect(dimTolOf(dim({ text: "50 ±0,05" }))).toEqual({ tol: { kind: "sym", v: 0.05 }, src: "text" });
    expect(dimTolOf(dim({}))).toBeNull();
  });
  it("zápisy úchylek: ±, +/−, uložení; mezní úchylky k jmenovitému rozměru", () => {
    expect(parseDimTol("+0,1/−0,05")).toEqual({ kind: "dev", upper: 0.1, lower: -0.05 });
    expect(parseDimTol("±0,02")).toEqual({ kind: "sym", v: 0.02 });
    expect(parseDimTol("H7/g6")).toEqual({ kind: "fit", code: "H7/g6" });
    expect(parseDimTol("abc")).toBeNull();
    expect(dimTolDeviations({ kind: "fit", code: "H7" }, 40)).toEqual({ upper: 0.025, lower: 0 });
    expect(dimTolDeviations({ kind: "limits", max: 30.1, min: 29.95 }, 30)!.lower).toBeCloseTo(-0.05);
    expect(fmtDimTol({ kind: "dev", upper: 0.1, lower: -0.05 })).toBe("+0,1/−0,05");
    expect(fmtDimTol({ kind: "limits", max: 30.1, min: 29.95 })).toBe("(30,1/29,95)");
  });
});

describe("K1-kódy – brána exportu a úroveň drawing.dims-incomplete", () => {
  const miss: DimReq = { id: "brep:round:5", kind: "size", label: "4× R5 (Zaoblení 1 · F11, F12, F13, F14)", source: "výsledné těleso", dim: "rad", value: 5, status: "missing", entity: { t: "round", faces: [10, 11, 12, 13] }, view: "top" } as DimReq;
  const res = { items: [miss], size: { ok: 0, total: 1 }, pos: { ok: 0, total: 0 }, aux: [], unchecked: [], baked: false, brep: true, overridden: [{ ann: "a2", text: "60" }], tol: { marked: 0, ok: 0, missing: [], over: [] } } as unknown as DimCompleteResult;
  it("list agenta (nebo bez původu, nebo ze souboru otevřeného agentem – OPP1-15) = ✗ a export odmítnut; list člověka projde", () => {
    expect(agentSheet(undefined)).toBe(true);
    expect(agentSheet({ by: "agent" })).toBe(true);
    expect(agentSheet({ by: "user" })).toBe(false);
    expect(agentSheet({ by: "loaded" })).toBe(true);
    let err: unknown = null;
    try {
      dimsGate({ by: "agent", name: "List 1" }, "List 1", res);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(CodedError);
    expect((err as CodedError).code).toBe("drawing.dims-incomplete");
    expect((err as CodedError).level).toBe("error");
    expect(() => dimsGate({ by: "user", name: "List 1" }, "List 1", res)).not.toThrow();
    expect(() => dimsGate({ by: "loaded", name: "List 1" }, "List 1", res)).toThrow(CodedError);
  });
  it("hláška panelu: agent error, člověk warn; data nesou položky s plochami, entitou a pohledem", () => {
    const a = dimCheckIssues(res, { sheetName: "List 1", agent: true }).find((i) => i.code === "drawing.dims-incomplete")!;
    const u = dimCheckIssues(res, { sheetName: "List 1" }).find((i) => i.code === "drawing.dims-incomplete")!;
    expect(a.level).toBe("error");
    expect(u.level).toBe("warn");
    expect(missingData(res)[0]).toMatchObject({ id: "brep:round:5", kind: "size", faces: [10, 11, 12, 13], entity: "round", view: "top" });
  });
  it("stampOrigin: nový / změněný list nese původ listu (by)", () => {
    const s: DrawingDoc = { id: "s1", name: "List 1", annotations: [], meta: {} } as unknown as DrawingDoc;
    expect(stampOrigin(undefined, s, "agent").by).toBe("agent");
    const u = stampOrigin(undefined, s, "user");
    expect(u.by).toBe("user");
    const moved = stampOrigin(u, { ...u, annotations: [{ id: "a1", view: "top", type: "note", at: [0, 0], text: "x" }] as DrawingAnnotation[] }, "agent");
    expect(moved.by).toBe("agent");
  });
});
