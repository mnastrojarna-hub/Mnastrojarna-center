/** Vlna 27 (MG27-06): pohled velké sestavy složený z průmětů dílů = pohled spočítaný jádrem najednou */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { placed } from "../asm-kernel";
import { makeDrawing, projectionStats, projectView, warmViews, type Cam, type DrawingMeta } from "../drawing";
import type { Placement, Vec2, Vec3 } from "../types";
import { setBigSolids } from "./parts";
import { makeScene, sliceLine, type Occluder } from "./visible";

type Shape = r.Shape3D;
beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

/** deska s dírou, šrouby v ní, natočené trubky, kulička za deskou */
function model(): Shape {
  const deska = r.makeBox([0, 0, 0], [120, 80, 10]).cut(r.makeCylinder(9, 20, [60, 40, -5])) as Shape;
  const sroub = r.makeCylinder(4, 30).fuse(r.makeCylinder(7, 5, [0, 0, 30])) as Shape;
  const trubka = r.makeBox([0, 0, 0], [20, 15, 90]).cut(r.makeBox([2, 2, -1], [18, 13, 91])) as Shape;
  const at = (s: Shape, position: Vec3, rotation: Vec3 = [0, 0, 0]) => placed(s, { position, rotation } as Placement);
  return r.makeCompound([
    at(deska, [0, 0, 0]),
    at(deska, [0, 0, 40]),
    at(deska, [130, 0, 0], [90, 0, 0]),
    ...([[10, 10], [110, 10], [10, 70], [110, 70]] as Vec2[]).map(([x, y]) => at(sroub, [x, y, 14])),
    at(sroub, [60, 40, 52]),
    at(trubka, [30, 20, 66], [0, 40, 0]),
    at(trubka, [60, 60, 65], [-35, 20, 10]),
    at(trubka, [140, 20, 10], [0, 0, 30]),
    at(r.makeSphere(12) as Shape, [60, 40, 25]),
  ]) as unknown as Shape;
}
const CAMS: Record<string, Cam> = {
  front: { d: [0, -1, 0], x: [1, 0, 0] },
  top: { d: [0, 0, 1], x: [1, 0, 0] },
  right: { d: [1, 0, 0], x: [0, 1, 0] },
  iso: { d: [1 / Math.sqrt(3), -1 / Math.sqrt(3), 1 / Math.sqrt(3)], x: [Math.SQRT1_2, Math.SQRT1_2, 0] },
};
const seg = (q: Vec2, a: Vec2, b: Vec2) => {
  const [x, y] = [b[0] - a[0], b[1] - a[1]];
  const L = x * x + y * y;
  const t = L ? Math.max(0, Math.min(1, ((q[0] - a[0]) * x + (q[1] - a[1]) * y) / L)) : 0;
  return Math.hypot(a[0] + x * t - q[0], a[1] + y * t - q[1]);
};
/** podíl délky čar `A`, který leží na čarách `B` */
function covered(A: Vec2[][], B: Vec2[][], tol = 0.12): number {
  const segs = B.flatMap((l) => l.slice(1).map((q, i): [Vec2, Vec2] => [l[i], q]));
  let [all, ok] = [0, 0];
  for (const l of A)
    for (let i = 1; i < l.length; i++) {
      const L = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
      const n = Math.max(1, Math.ceil(L / 0.7));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const q: Vec2 = [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * t, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * t];
        all += L / n;
        if (segs.some(([a, b]) => seg(q, a, b) < tol)) ok += L / n;
      }
    }
  return ok / all;
}

describe("složený pohled = pohled jádra", () => {
  for (const [name, cam] of Object.entries(CAMS))
    it(name, () => {
      setBigSolids(1e9);
      const whole = projectView(model(), name, cam, true);
      setBigSolids(3);
      const n0 = projectionStats.hlr;
      const big = projectView(model(), name, cam, true);
      setBigSolids(null);
      expect(projectionStats.hlr - n0).toBeLessThan(12); // 12 těles, 4 díly v nejvýš 9 natočeních – každé jednou
      const of = (v: typeof whole, layer: string) => v.polys.filter((p) => p.layer === layer).map((p) => p.pts);
      // hrana za hranou téhož místa: viditelné čáry se kryjí oběma směry
      expect(covered(of(whole, "visible"), of(big, "visible"))).toBeGreaterThan(0.995);
      expect(covered(of(big, "visible"), of(whole, "visible"))).toBeGreaterThan(0.995);
      // celek kreslí mezi skryté čáry i švy kulových a válcových ploch (~2 %), průmět dílu ne
      expect(covered(of(whole, "hidden"), [...of(big, "hidden"), ...of(big, "visible")])).toBeGreaterThan(0.97);
      for (const k of ["x0", "y0", "w", "h"] as const) expect(big[k]).toBeCloseTo(whole[k], 2);
      // hrany pro kótování: stejné kružnice a oblouky jako v celku
      const arcs = (v: typeof whole) => v.ents.filter((e) => e.t === "arc" && !e.hidden && Math.abs(e.da) > 6).length;
      expect(arcs(big)).toBe(arcs(whole));
    }, 120_000);
});

describe("průměty předem (VE28-10)", () => {
  const meta = { name: "S", partNumber: "", material: "", date: "" } as unknown as DrawingMeta;
  for (const [name, opts] of Object.entries({
    "tři pohledy a izometrie": { views: { front: true, top: true, right: true, iso: true } },
    "skryté hrany a řez": { hidden: true, hiddenInSections: true, views: { front: true, top: true, iso: false }, section: { plane: "XZ", offset: 40 } },
  } as unknown as Record<string, Parameters<typeof makeDrawing>[2]>))
    it(name, async () => {
      setBigSolids(3);
      const plain = makeDrawing(model(), meta, opts);
      const body = model();
      await warmViews(body, opts);
      const n0 = projectionStats.hlr;
      const warm = makeDrawing(body, meta, opts);
      setBigSolids(null);
      expect(warm.svg).toBe(plain.svg);
      // znovu se promítají jen tělesa rozříznutá rovinou řezu
      expect(projectionStats.hlr - n0).toBeLessThanOrEqual(opts?.section ? 8 : 0);
    }, 120_000);
});

it("průmět dílu volného tvaru nemá zbytečné body a leží na přesném obrysu (VE28-10)", () => {
  // hladký profil proložený mnoha body – jako lopatka z průřezů
  const profil = Array.from({ length: 17 }, (_, i): Vec2 => i === 16 ? [0, 0] : ((t): Vec2 => [22 - 22 * Math.cos(t), 5 * Math.sin(t) + 3 * Math.sin(t / 2)])((i / 8) * Math.PI));
  const pero = (z: number) => r.drawPointsInterpolation(profil).sketchOnPlane("XY", z);
  const lopatka = (pero(0) as r.Sketch).extrude(60) as Shape;
  const many = () => r.makeCompound([0, 1, 2, 3].map((i) => placed(lopatka, { position: [0, i * 250, 0], rotation: [0, 0, 10 * i] } as Placement))) as unknown as Shape;
  setBigSolids(1e9);
  const whole = projectView(many(), "iso", CAMS.iso, false);
  setBigSolids(3);
  const big = projectView(many(), "iso", CAMS.iso, false);
  setBigSolids(null);
  const pts = (v: typeof whole) => v.polys.map((p) => p.pts);
  const n = (v: typeof whole) => pts(v).reduce((k, p) => k + p.length, 0);
  expect(n(big)).toBeLessThan(n(whole) / 2);
  expect(covered(pts(whole), pts(big), 0.045)).toBeGreaterThan(0.999);
  expect(covered(pts(big), pts(whole), 0.045)).toBeGreaterThan(0.999);
}, 120_000);

it("samostatná koule: obrys jako jedna kružnice (dřív chyba „Unexpected numItems value: 0“)", () => {
  const v = projectView(r.makeSphere(12) as Shape, "front", CAMS.front, true);
  expect(v.ents.filter((e) => e.t === "arc" && Math.abs(Math.abs(e.da) - 2 * Math.PI) < 1e-3 && Math.abs(e.r - 12) < 1e-3)).toHaveLength(1);
  expect(v.w).toBeCloseTo(24, 2);
});

describe("zakrývání (bez jádra)", () => {
  /** čtverec ze dvou trojúhelníků v hloubce z */
  const quad = (x0: number, y0: number, x1: number, y1: number, z: number): Occluder => ({ p: Float64Array.from([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z]), t: Uint32Array.from([0, 1, 2, 0, 2, 3]), tol: 0.01, lo: [x0, y0, z], hi: [x1, y1, z] });
  it("tenký díl přes dlouhou hranu zakryje přesně svou šířku", () => {
    const s = makeScene([quad(0, 0, 2000, 10, 0), quad(700, -50, 700.8, 50, 5)]);
    const v = s.visible(0, [[0, 0], [2000, 0]])!;
    expect(v).toHaveLength(2);
    expect(v[0][1] * 2000).toBeCloseTo(700, 3);
    expect(v[1][0] * 2000).toBeCloseTo(700.8, 3);
    expect(s.visible(1, [[700, -50], [700, 50]])).toBeNull(); // přední díl je celý vidět
  });
  it("čára za společnou hranou dvou trojúhelníků je zakrytá", () => {
    const s = makeScene([quad(2, 2, 8, 8, 0), quad(0, 0, 10, 10, 5)]);
    expect(s.visible(0, [[2, 2], [8, 8]])).toEqual([]);
  });
  it("dotyk není zakrytí", () => {
    const s = makeScene([quad(0, 0, 10, 10, 0), quad(5, 0, 15, 10, 0)]);
    expect(s.visible(0, [[0, 5], [10, 5]])).toBeNull();
  });
  it("část lomené čáry", () => {
    expect(sliceLine([[0, 0], [10, 0], [10, 10]], 0.5, 1.5)).toEqual([[5, 0], [10, 0], [10, 5]]);
  });
});
