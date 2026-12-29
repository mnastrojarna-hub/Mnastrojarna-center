/**
 * W27-P1: ohyb podle čáry nesmí zaplnit otvor vyvrtaný před ním (model, STEP i rozvin souhlasí) a úleva ohybu z hrany se kreslí
 * do rozvinu, DXF i plochého dílu.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildShape } from "../build";
import { exactCheck, isValidShape } from "../check";
import { newExtFeature } from "../defaults";
import { emptyDoc, type CadDoc, type Feature, type SketchEntity, type Vec3 } from "../types";
import { dxfForSketch } from "../sketch-dxf-import";
import "./index";
import { bendAllowance, flatToDxf, polygonArea, segsPolygon, type FlatLayout } from "./sheetmetal-flat";
import { kernelLayout } from "./sheetmetal-flat-kernel";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

const T = 2;
const RB = 2;
const K = 0.44;
const BA = bendAllowance(90, RB, T, K);
/** objem ohybu 90° na 1 mm² pruhu rozvinu */
const Q = ((Math.PI / 2) * ((RB + T) ** 2 - RB ** 2)) / 2 / BA;

const sketch = (id: string, entities: unknown[]): Feature => ({ id, name: id, type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: entities as SketchEntity[] }) as Feature;
const hole = (name: string, position: Vec3, diameter: number, more: object = {}): Feature => ({ id: name, name, type: "hole", position, axis: "Z", flip: false, diameter, depth: 0, cbDiameter: 0, cbDepth: 0, ...more }) as unknown as Feature;
const rect = (cx: number, cy: number, w: number, h: number) => ({ id: "e1", type: "rect", cx, cy, w, h, r: 0, angle: 0 });

function plate(entities: unknown[] = [rect(0, 0, 100, 60)]): CadDoc {
  const doc = emptyDoc("Plech");
  doc.features.push(sketch("s1", entities));
  const base = newExtFeature(doc, "sheet.base", {});
  if (base.type === "ext") base.data = { ...base.data, sketchId: "s1", direction: "normal", t: T, r: RB, k: K };
  doc.features.push(base);
  return doc;
}
/** ohyb podle svislé čáry x = 0 (pruh 0…BA, ohýbá se pravá strana), nebo podle vlastní čáry */
function bend(doc: CadDoc, a = [0, -40], b = [0, 40], data: object = {}) {
  doc.features.push(sketch("cara", [{ id: "l", type: "line", a, b }]));
  const f = newExtFeature(doc, "sheet.bend", {});
  if (f.type === "ext") f.data = { ...f.data, sketchId: "cara", side: "right", angle: 90, radius: 0, direction: "up", ...data };
  doc.features.push(f);
  return doc;
}
const area = (l: FlatLayout["outer"]) => Math.abs(polygonArea(segsPolygon(l)));
async function ok(doc: CadDoc) {
  const res = await buildShape(doc);
  expect(res.status.map((s) => s.error ?? "ok")).toEqual(res.status.map(() => "ok"));
  return res.body as r.Shape3D;
}
/** STEP zpátky: platné těleso téhož objemu */
async function stepVolume(body: r.Shape3D) {
  return r.measureVolume((await r.importSTEP(body.blobSTEP())) as r.Shape3D);
}
async function unfoldedVolume(doc: CadDoc) {
  const d = structuredClone(doc);
  d.features.push(newExtFeature(d, "sheet.unfold", {}));
  return r.measureVolume(await ok(d));
}

describe("ohyb podle čáry a otvor vyvrtaný před ním", () => {
  const cases: [string, Feature[], number, number][] = [
    // název, prvky před ohybem, plocha otvoru v pruhu ohybu, celá plocha otvorů
    ["díra celá v ohybu", [hole("d", [BA / 2, 15, 2], 3)], Math.PI * 2.25, Math.PI * 2.25],
    ["tři díry v ohybu", [hole("d", [BA / 2, 15, 2], 3), hole("e", [BA / 2, 0, 2], 2), hole("f", [BA / 2, -15, 2], 1)], Math.PI * 3.5, Math.PI * 3.5],
  ];
  for (const [nm, f, inBend, all] of cases)
    it(`${nm}: zůstane v modelu, ve STEPu i v rozvinu`, async () => {
      const doc = plate();
      doc.features.push(...f);
      bend(doc);
      const body = await ok(doc);
      expect(r.measureVolume(body)).toBeCloseTo((100 - BA) * 60 * T + BA * 60 * Q - inBend * Q - (all - inBend) * T, 1);
      expect(exactCheck(body).valid).toBe(true);
      expect(body.solids).toHaveLength(1);
      expect(await stepVolume(body)).toBeCloseTo(r.measureVolume(body), 2);
      const lay = await kernelLayout(doc);
      expect(lay.holes).toHaveLength(f.length);
      expect(lay.holes.reduce((s, h) => s + area(h), 0) / all).toBeCloseTo(1, 1);
      expect(await unfoldedVolume(doc)).toBeCloseTo((6000 - all) * T, 1);
    }, 120_000);

  it("díra přes čáru ohybu do obou rovných ploch, drážka a zářez v okraji", async () => {
    for (const [f, removed] of [
      [[hole("d", [1, 5, 2], 12)], Math.PI * 36],
      [[sketch("s2", [rect(BA / 2, 0, 20, 6)]), { id: "x", name: "Drážka", type: "extrude", sketchId: "s2", distance: 5, symmetric: true, reverse: false, mode: "cut" } as Feature], 120],
      [[sketch("s2", [rect(1, 30, 3, 10)]), { id: "x", name: "Zářez", type: "extrude", sketchId: "s2", distance: 5, symmetric: true, reverse: false, mode: "cut" } as Feature], 15],
    ] as [Feature[], number][]) {
      const doc = plate();
      doc.features.push(...f);
      const flat = r.measureVolume(await ok(doc));
      expect(flat).toBeCloseTo((6000 - removed) * T, 1);
      // kolik plochy leží v pruhu ohybu: rovný plech oříznutý na pruh
      const strip = r.measureVolume(((await ok(doc)).clone().intersect(r.makeBox([0, -100, -1], [BA, 100, 5])) as r.Shape3D)) / T;
      bend(doc);
      const body = await ok(doc);
      const nm = f.at(-1)!.name;
      expect(r.measureVolume(body), nm).toBeCloseTo(flat - strip * T + strip * Q, 1);
      expect(exactCheck(body).valid, nm).toBe(true);
      expect(body.solids, nm).toHaveLength(1);
      expect(await stepVolume(body), nm).toBeCloseTo(r.measureVolume(body), 2);
      expect(await unfoldedVolume(doc), nm).toBeCloseTo(flat, 1);
    }
  }, 180_000);

  it("šikmá čára a nepravoúhlý obrys: oblouk nepřesahuje plech", async () => {
    const tri = [[-50, -30], [50, -30], [50, 30], [-20, 30]].map((a, i, p) => ({ id: `t${i}`, type: "line", a, b: p[(i + 1) % 4] }));
    for (const [doc, a, b] of [
      [plate(), [-20, -40], [20, 40]],
      [plate(tri), [-60, 0], [60, 0]],
    ] as [CadDoc, number[], number[]][]) {
      const flat = r.measureVolume(await ok(doc));
      bend(doc, a, b);
      const body = await ok(doc);
      // ohyb má proti rovnému pruhu jen jiný objem na plochu: celková plocha rozvinu zůstává
      const bendArea = (flat - r.measureVolume(body)) / (T - Q);
      expect(bendArea).toBeGreaterThan(0);
      expect(await unfoldedVolume(doc)).toBeCloseTo(flat, 1);
      const u = [b[0] - a[0], b[1] - a[1]].map((x) => x / Math.hypot(b[0] - a[0], b[1] - a[1]));
      const w = [u[1], -u[0]];
      const strip = r.drawRectangle(400, BA).translate(0, BA / 2).sketchOnPlane(new r.Plane([a[0], a[1], -1], [u[0], u[1], 0], [0, 0, 1])).extrude(5) as r.Shape3D;
      const mirrored = r.drawRectangle(400, BA).translate(0, -BA / 2).sketchOnPlane(new r.Plane([a[0], a[1], -1], [u[0], u[1], 0], [0, 0, 1])).extrude(5) as r.Shape3D;
      void w;
      const base = (await buildShape(doc, 1)).body as r.Shape3D;
      const areas = [strip, mirrored].map((s) => r.measureVolume(base.clone().intersect(s) as r.Shape3D) / T);
      expect(Math.min(...areas.map((x) => Math.abs(x - bendArea)))).toBeLessThan(0.05);
      expect(exactCheck(body).valid).toBe(true);
    }
  }, 180_000);

  it("co kolmo skrz ohyb nejde, ohyb zastaví a řekne proč", async () => {
    for (const [f, re] of [
      [hole("slepá", [BA / 2, 0, 2], 3, { depth: 1 }), /Ohyb zastaven.*nejde kolmo skrz/],
      [hole("zahloubená", [BA / 2, 0, 2], 2, { kind: "countersink", csDiameter: 4, csAngle: 90 }), /Ohyb zastaven.*nejde kolmo skrz/],
      [{ id: "b", name: "Nálitek", type: "box", size: [10, 10, 5], position: [0, 0, 2], centered: true, mode: "add" } as Feature, /Ohyb zastaven.*mimo tloušťku/],
    ] as [Feature, RegExp][]) {
      const doc = plate();
      doc.features.push(f);
      bend(doc);
      const st = (await buildShape(doc)).status.at(-1)!;
      expect(st.ok, f.name).toBe(false);
      expect(st.error, f.name).toMatch(re);
    }
  }, 120_000);
});

/** počet průchozích otvorů tělesa z topologie (Eulerův vztah; platí i pro stěny, které nejsou válcové) */
function through(body: r.Shape3D): number {
  const seen = new Set<string>();
  for (const e of body.edges) for (const p of [e.startPoint, e.endPoint]) seen.add([p.x, p.y, p.z].map((v) => Math.round(v * 1e4)).join());
  const inner = body.faces.reduce((n, f) => n + (f.clone() as r.Face).innerWires().length, 0);
  return 1 - (seen.size - body.edges.length + body.faces.length - inner) / 2;
}
/** obrysy vrstvy OBRYS z DXF načteného stejným čtením jako „Vložit DXF“: počet uzavřených smyček a otevřených konců */
function dxfLoops(dxf: string) {
  const { entities } = dxfForSketch(dxf, { layers: ["OBRYS"] });
  const key = (p: number[]) => p.map((v) => Math.round(v * 100)).join();
  const links = new Map<string, string[]>();
  let loops = 0;
  for (const e of entities) {
    if (e.type === "circle") loops++;
    else if (e.type === "line" || e.type === "arc") {
      const end = e.type === "arc" ? e.c : e.b;
      for (const [a, b] of [[e.a, end], [end, e.a]]) links.set(key(a), [...(links.get(key(a)) ?? []), key(b)]);
    }
  }
  const open = [...links.values()].filter((l) => l.length !== 2).length;
  const left = new Set(links.keys());
  while (left.size) {
    loops++;
    const todo = [[...left][0]];
    while (todo.length) {
      const k = todo.pop()!;
      if (left.delete(k)) todo.push(...links.get(k)!);
    }
  }
  return { loops, open };
}

describe("soubory po zpětném načtení", () => {
  it("ohnutý plech se třemi dírami v ohybu a jednou v ploše: počet děr a objem ze STEP i počet obrysů z DXF", async () => {
    const doc = plate();
    doc.features.push(hole("d", [BA / 2, 15, 2], 3), hole("e", [BA / 2, 0, 2], 2), hole("f", [1, -15, 2], 8), hole("g", [-25, 0, 2], 10));
    bend(doc);
    const body = await ok(doc);
    const back = (await r.importSTEP(body.blobSTEP())) as r.Shape3D;
    expect(through(body)).toBe(4);
    expect(through(back)).toBe(4);
    expect(isValidShape(back)).toBe(true);
    expect(r.measureVolume(back)).toBeCloseTo(r.measureVolume(body), 2);
    expect(dxfLoops(flatToDxf(await kernelLayout(doc)))).toEqual({ loops: 5, open: 0 });
  }, 120_000);
});

describe("úleva ohybu z hrany v rozvinu", () => {
  /** deska s ohybem z hrany y = +30 (a volitelně i z x = +50) s úlevou */
  async function flanged(data: object, second?: object) {
    const doc = plate();
    const add = async (on: (p: { x: number; y: number; z: number }) => boolean, d: object) => {
      const body = await ok(doc);
      const ei = body.edges.findIndex((e) => e.geomType === "LINE" && [e.startPoint, e.endPoint].every((p) => on(p) && Math.abs(p.z - T) < 1e-6));
      expect(ei).toBeGreaterThanOrEqual(0);
      const f = newExtFeature(doc, "sheet.flange", { edges: [ei] });
      if (f.type === "ext") f.data = { ...f.data, length: 20, angle: 90, radius: 0, ...d };
      doc.features.push(f);
    };
    await add((p) => Math.abs(p.y - 30) < 1e-6, data);
    if (second) await add((p) => Math.abs(p.x - 50) < 1e-6, second);
    return doc;
  }
  const RECT = { relief: "rect", reliefWidth: 4, reliefDepth: 5 };
  const OVAL = { relief: "obround", reliefWidth: 4, reliefDepth: 5 };
  const lines = (l: FlatLayout) => l.outer.flatMap((s) => (s.kind === "line" ? [[...s.a, ...s.b].map((v) => +v.toFixed(3))] : []));

  for (const position of ["bendOutside", "materialInside"] as const)
    for (const flip of [false, true])
      it(`${position}${flip ? ", na opačnou stranu" : ""}: obdélník i ovál v obrysu, v DXF i v plochém dílu`, async () => {
        const sh = position === "materialInside" ? RB + T : 0;
        const none = await kernelLayout(await flanged({ position, flip }));
        for (const [d, cut] of [[RECT, 2 * 20], [OVAL, 2 * (20 + 2 * Math.PI)]] as const) {
          const doc = await flanged({ position, flip, ...d });
          const lay = await kernelLayout(doc);
          expect(lay.warnings).toEqual([]);
          expect(area(none.outer) - area(lay.outer)).toBeCloseTo(cut, 0);
          // dno a bok levého zářezu: šířka 4 od kraje, hloubka 5 za začátkem ohybu
          const y0 = 30 - sh;
          const has = (q: number[]) => lines(lay).some((l) => [l, [...l.slice(2), ...l.slice(0, 2)]].some((m) => m.every((v, i) => Math.abs(v - q[i]) < 1e-3)));
          expect(has([-46, y0, -46, y0 - 5])).toBe(true);
          expect(has([46, y0, 46, y0 - 5])).toBe(true);
          if (d === RECT) expect(has([-50, y0 - 5, -46, y0 - 5])).toBe(true);
          else expect(lay.outer.filter((s) => s.kind === "arc")).toHaveLength(2);
          // DXF nese stejné úseky ve vrstvě OBRYS
          const dxf = flatToDxf(lay);
          expect(dxf.split("\nLINE\n").filter((x) => /^8\nOBRYS\n/.test(x) && x.includes(`\n${y0 - 5}\n`) && x.includes("\n-46\n")).length).toBeGreaterThan(0);
          expect(dxf.split("\nARC\n").length - 1).toBe(d === OVAL ? 2 : 0);
          // plochý díl (z něj se kreslí výkres rozvinu) a ohnutý model: stejně odebraný materiál
          const flatV = (await unfoldedVolume(await flanged({ position, flip }))) - (await unfoldedVolume(doc));
          const bentV = r.measureVolume(await ok(await flanged({ position, flip }))) - r.measureVolume(await ok(doc));
          expect(flatV).toBeCloseTo(cut * T, 1);
          expect(bentV).toBeCloseTo(cut * T, 1);
        }
      }, 180_000);

  it("zářezy zůstanou i po zpětném načtení DXF a STEP plochého dílu", async () => {
    const plain = await flanged({});
    for (const [d, cut, arcs] of [[RECT, 40, 0], [OVAL, 40 + 4 * Math.PI, 2]] as const) {
      const doc = await flanged(d);
      const dxf = flatToDxf(await kernelLayout(doc));
      expect(dxfLoops(dxf)).toEqual({ loops: 1, open: 0 });
      expect(dxfForSketch(dxf, { layers: ["OBRYS"] }).entities.filter((e) => e.type === "arc")).toHaveLength(arcs);
      const un = structuredClone(doc);
      un.features.push(newExtFeature(un, "sheet.unfold", {}));
      expect((await unfoldedVolume(plain)) - (await stepVolume(await ok(un)))).toBeCloseTo(cut * T, 1);
    }
  }, 120_000);

  it("výchozí hloubka = tloušťka plechu; druhá příruba vedle první se dál najde a rozvin sedí s modelem", async () => {
    const doc = await flanged({ relief: "rect", reliefWidth: 3 });
    const lay = await kernelLayout(doc);
    expect(area((await kernelLayout(await flanged({}))).outer) - area(lay.outer)).toBeCloseTo(2 * 3 * T, 6);
    // hrana x = 50 je po úlevě kratší (−30…28) – další ohyb na ni navazuje
    const two = await flanged({ relief: "rect", reliefWidth: 3 }, { relief: "none" });
    const l2 = await kernelLayout(two);
    expect(l2.bends).toHaveLength(2);
    expect(area(l2.outer) - area(lay.outer)).toBeCloseTo(58 * (BA + 20), 6);
  }, 120_000);

  it("úleva, která plech rozdělí nebo zasáhne vedlejší ohyb, rozvin zastaví", async () => {
    const wide = await flanged({ relief: "rect", reliefWidth: 50, reliefDepth: 5 });
    await expect(kernelLayout(wide)).rejects.toThrow(/Rozvin zastaven/);
    const d = structuredClone(wide);
    d.features.push(newExtFeature(d, "sheet.unfold", {}));
    const st = (await buildShape(d)).status.at(-1)!;
    expect(st.ok).toBe(false);
    expect(st.error).toMatch(/Rozvin zastaven/);
  }, 120_000);
});
