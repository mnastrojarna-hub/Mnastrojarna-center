/** Vlna 24, stopa a – parametry a reference dílu (regresní testy). */
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "./build";
import { datumCycleRef } from "./refs";
import { deleteVariable, renameVariable, resolveDoc, unbindParam, variableUses } from "./params";
import { runExportJob } from "./engine/export-job";
import { emptyDoc, type CadDoc, type Feature } from "./types";
import "./ext/index";
import "./feat/index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 60_000);

const box: Feature = { id: "b", name: "Kvádr 1", type: "box", size: [20, 20, 20], position: [0, 0, 0], centered: false, mode: "new" } as Feature;
const doc = (features: Feature[], extra: Partial<CadDoc> = {}): CadDoc => ({ ...emptyDoc(), features, ...extra });

describe("QA3-B02 – cyklický odkaz pomocné roviny", () => {
  it("odkaz na sebe samu i na pozdější rovinu se odmítne a rovina se neposune", async () => {
    const self: Feature = { id: "p5", name: "Rovina 5", type: "datum", origin: [0, 0, 25], normal: [0, 0, 1], xDir: [1, 0, 0], size: 50, planeDef: { kind: "datum", featureId: "p5", offset: 5 } } as Feature;
    const res = await buildDoc(doc([box, self]));
    const st = res.status.find((s) => s.id === "p5");
    expect(st?.ok).toBe(false);
    expect(st?.error).toMatch(/Cyklick/);
    expect(res.resolved?.datums?.p5).toBeUndefined();
    // nepřímý cyklus A → B → A
    const a: Feature = { id: "pa", name: "Rovina A", type: "datum", origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0], size: 50, planeDef: { kind: "datum", featureId: "pb", offset: 1 } } as Feature;
    const b: Feature = { id: "pb", name: "Rovina B", type: "datum", origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0], size: 50, planeDef: { kind: "datum", featureId: "pa", offset: 1 } } as Feature;
    expect(datumCycleRef([box, a, b], "pa", (a as { planeDef?: unknown }).planeDef)).toBe("Rovina B");
    expect(datumCycleRef([box, a, b], "pb", (b as { planeDef?: unknown }).planeDef)).toBeNull();
    // odkaz na rovinu výše ve stromu je v pořádku
    const ok = await buildDoc(doc([box, b, { ...a, planeDef: { kind: "datum", featureId: "pb", offset: 3 } } as Feature]));
    expect(ok.status.find((s) => s.id === "pa")?.ok).toBe(true);
  }, 60_000);
});

describe("proměnné a vazby (B41 / NAV-03, NAV-04, NAV-07 / B42)", () => {
  const base = (): CadDoc => doc([{ ...box, size: [60, 40, 10] } as Feature], { variables: [{ name: "delka", expr: "80" }, { name: "w", expr: "delka/2" }], bindings: { "b:size.0": "delka", "b:size.1": "delka/2" } });
  const size = (d: CadDoc) => (resolveDoc(d).doc.features[0] as unknown as { size: number[] }).size;

  it("přejmenování delka → L přepíše vazby i výrazy, rozměr zůstane 80 × 40", () => {
    const d = renameVariable(base(), "delka", "L");
    expect(d.bindings).toEqual({ "b:size.0": "L", "b:size.1": "L/2" });
    expect(d.variables?.[1].expr).toBe("L/2");
    expect(resolveDoc(d).errors).toEqual([]);
    expect(size(d).slice(0, 2)).toEqual([80, 40]);
    expect(() => renameVariable(base(), "delka", "w")).toThrow(/už existuje/);
  });

  it("smazání použité proměnné dosadí poslední hodnotu – žádná nevyřešená vazba, stejné těleso", () => {
    expect(variableUses(base(), "delka")).toEqual(["w", "Kvádr 1 · size.0", "Kvádr 1 · size.1"]);
    const d = deleteVariable(base(), "delka");
    expect(d.variables?.map((v) => v.name)).toEqual(["w"]);
    expect(resolveDoc(d).errors).toEqual([]);
    expect(size(d).slice(0, 2)).toEqual([80, 40]);
  });

  it("zrušení vazby ponechá aktuální vyhodnocenou hodnotu (50, ne uložených 40)", () => {
    const d0 = doc([{ ...box, size: [40, 40, 10] } as Feature], { variables: [{ name: "a", expr: "50" }], bindings: { "b:size.0": "a" } });
    const d = unbindParam(d0, "b:size.0");
    expect(d.bindings).toEqual({});
    expect((d.features[0] as unknown as { size: number[] }).size[0]).toBe(50);
  });

  it("export s nevyřešeným parametrem se odmítne (nevydá se jako platný)", async () => {
    const kernel = { check: vi.fn(async () => ({ status: [], paramErrors: ["Kvádr 1 (size.0): Neznámá proměnná „delka“."], solid: true })), exportFile: vi.fn(), exportStats: vi.fn() };
    const write = vi.fn();
    await expect(runExportJob(base(), "step", { kernel: kernel as never, write })).rejects.toThrow(/nevyřešené parametry/);
    expect(kernel.exportFile).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });
});

describe("QA2-01 – skica na pomocné rovině následuje rodiče", () => {
  it("výška kvádru 20 → 30: rovina i skica (starší soubor bez planeDef) se posunou na Z30", async () => {
    const fs = await import("node:fs");
    const d0 = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../testdata/qa2/QA-FULL-02_REFERENCE.mncad"), "utf8")) as CadDoc;
    const d = { ...d0, features: d0.features.map((f) => (f.type === "box" ? ({ ...f, size: [60, 40, 30] } as Feature) : f)) };
    const res = await buildDoc(d);
    expect(res.status.every((s) => s.ok)).toBe(true);
    expect(res.resolved?.datums?.k91om3e?.origin[2]).toBeCloseTo(30, 6);
    const pl = res.resolved?.planes?.mo74ehs;
    expect(pl?.kind === "custom" && pl.origin[2]).toBeCloseTo(30, 6);
    // nová skica s planeDef → stejně
    const d2 = { ...d, features: d.features.map((f) => (f.type === "sketch" ? ({ ...f, planeDef: { kind: "datum", featureId: "k91om3e" } } as Feature) : f)) };
    const pl2 = (await buildDoc(d2)).resolved?.planes?.mo74ehs;
    expect(pl2?.kind === "custom" && pl2.origin[2]).toBeCloseTo(30, 6);
  }, 60_000);
});

describe("QA3-B03 / QA3-B04 – tečna kružnice, mimoběžné hrany", () => {
  it("bod + normála „Tečna křivky“ na horní kružnici válce dá tečnu v XY, ne osu", async () => {
    const { resolvePlaneDef } = await import("./ref-resolve");
    const body = r.makeCylinder(20, 40) as unknown as r.Shape3D;
    const idx = body.edges.findIndex((e) => Math.abs(e.pointAt(0).z - 40) < 1e-6 && Math.abs(e.pointAt(0.5).z - 40) < 1e-6);
    expect(idx).toBeGreaterThanOrEqual(0);
    const ctx = { body, sketches: new Map(), features: [] };
    const p = resolvePlaneDef(ctx, { kind: "pointNormal", p: { kind: "xyz", p: [20, 0, 40] }, dir: { kind: "tangent", ref: { kind: "edge", index: idx } } } as never);
    expect(Math.abs(p.normal[2])).toBeLessThan(1e-6);
    expect(Math.abs(p.normal[1])).toBeCloseTo(1, 6);
  });

  it("rovina ze dvou mimoběžných hran se odmítne, z různoběžných vznikne", async () => {
    const { resolvePlaneDef } = await import("./ref-resolve");
    const body = r.makeBaseBox(20, 20, 20) as unknown as r.Shape3D;
    const ctx = { body, sketches: new Map(), features: [] };
    const es = body.edges.map((e, i) => ({ i, a: [e.startPoint.x, e.startPoint.y, e.startPoint.z], b: [e.endPoint.x, e.endPoint.y, e.endPoint.z] }));
    const vertical = es.find((e) => e.a[0] === e.b[0] && e.a[1] === e.b[1])!;
    // vodorovná hrana na protější straně nahoře, která svislou hranu neprotíná (mimoběžná)
    const skew = es.find((e) => e.a[2] === e.b[2] && e.a[2] > 0 && ![e.a, e.b].some((p) => p[0] === vertical.a[0] && p[1] === vertical.a[1]))!;
    const def = (x: number, y: number) => ({ kind: "twoEdges", a: { kind: "edge", index: x }, b: { kind: "edge", index: y } }) as never;
    expect(() => resolvePlaneDef(ctx, def(vertical.i, skew.i))).toThrow(/mimoběžné/);
    const touching = es.find((e) => e.a[2] === e.b[2] && [e.a, e.b].some((p) => p[0] === vertical.a[0] && p[1] === vertical.a[1]))!;
    expect(() => resolvePlaneDef(ctx, def(vertical.i, touching.i))).not.toThrow();
  });
});

describe("A4 – úhel rotace mimo 0–360 se odmítne, ne tiše ořízne", () => {
  it("−360 a 720 → chyba s vysvětlením; 360 a 90 projdou", async () => {
    const sk = { id: "s", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "e", type: "rect", cx: 20, cy: 0, w: 10, h: 10, r: 0, angle: 0 }] } as unknown as Feature;
    const rev = (angle: number) => ({ id: "r", name: "Rotace 1", type: "revolve", sketchId: "s", axis: "y", angle, mode: "new" }) as unknown as Feature;
    for (const a of [-360, 720]) {
      const st = (await buildDoc(doc([sk, rev(a)]))).status.find((s) => s.id === "r");
      expect(st?.ok).toBe(false);
      expect(st?.error).toMatch(/mimo rozsah/);
    }
    for (const a of [360, 90]) expect((await buildDoc(doc([sk, rev(a)]))).status.find((s) => s.id === "r")?.ok).toBe(true);
  }, 60_000);
});

describe("QA2-05 – základní a pomocné roviny jako reference průsečnice", () => {
  it("průsečnice XY × XZ bez tělesa = osa X; pomocná rovina × YZ", async () => {
    const { resolveAxis } = await import("./ref-resolve");
    const ctx = { body: null, sketches: new Map(), features: [{ id: "p", name: "Rovina 1", type: "datum", origin: [0, 0, 5], normal: [0, 0, 1], xDir: [1, 0, 0], size: 50 } as Feature] };
    const a = resolveAxis(ctx, { kind: "twoPlanes", a: { kind: "csys", axis: "Z" }, b: { kind: "csys", axis: "Y" } }, null);
    expect(Math.abs(a.dir[0])).toBeCloseTo(1, 9);
    const b = resolveAxis(ctx, { kind: "twoPlanes", a: { kind: "datum", featureId: "p" }, b: { kind: "csys", axis: "X" } }, null);
    expect(Math.abs(b.dir[1])).toBeCloseTo(1, 9);
    expect(b.origin[2]).toBeCloseTo(5, 9);
  });
});

describe("QA3-B18 – Zrcadlit „Vybrané prvky“ bez výběru", () => {
  it("prázdný výběr = chyba, ne zrcadlení celého tělesa", async () => {
    const m = (featureIds?: string[]) => ({ id: "m", name: "Zrcadlení 1", type: "mirror", plane: "YZ", offset: -5, keepOriginal: true, ...(featureIds ? { featureIds } : {}) }) as unknown as Feature;
    const empty = await buildDoc(doc([box, m([])]));
    expect(empty.status.find((s) => s.id === "m")?.error).toMatch(/nevybrán žádný prvek/);
    const whole = await buildDoc(doc([box, m()]));
    expect(whole.status.find((s) => s.id === "m")?.ok).toBe(true);
  }, 60_000);
});
