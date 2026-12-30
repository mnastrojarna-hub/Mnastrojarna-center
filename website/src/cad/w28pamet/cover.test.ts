/** VE28-10: součásti celé zakryté jinými se nepromítají a na obraze to není poznat */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { placed } from "../asm-kernel";
import { makeDrawing, projectionStats, warmViews, type Cam, type DrawingMeta } from "../drawing";
import type { Placement, Vec3 } from "../types";
import { occsOf, setBigSolids } from "../w27velky/parts";
import { bigView, goneIn, type PartView } from "../w27velky/view";
import { hiddenItems, netOf, type Item } from "./cover";

type Shape = r.Shape3D;
const at = (s: Shape, position: Vec3, rotation: Vec3 = [0, 0, 0]) => placed(s, { position, rotation } as Placement);
const CAMS: Record<string, Cam> = {
  front: { d: [0, -1, 0], x: [1, 0, 0] },
  right: { d: [1, 0, 0], x: [0, 1, 0] },
  iso: { d: [1 / Math.sqrt(3), -1 / Math.sqrt(3), 1 / Math.sqrt(3)], x: [Math.SQRT1_2, Math.SQRT1_2, 0] },
};
const N = 24;
const TOP = N + 1;
/** skříň podél X (válec s dvěma okny v plášti) a v ní věnec lopatek, dole hřídel; poslední lopatka z ní vyčnívá čelem ven */
function model(): Shape {
  const alongX = (R: number, L: number, x: number) => at(r.makeCylinder(R, L) as Shape, [x, 0, 0], [0, 90, 0]);
  const shell = alongX(100, 300, 0).cut(alongX(92, 320, -10)).cut(r.makeBox([140, -110, -12], [170, -60, 12]) as Shape) as Shape;
  const flange = alongX(112, 10, 0).cut(alongX(92, 12, -1)) as Shape;
  const blade = r.makeBox([0, -3, 40], [30, 3, 88]) as Shape;
  const deg = (i: number): Vec3 => [(360 / N) * i + 4, 0, 0];
  return r.makeCompound([
    at(shell.fuse(flange) as Shape, [0, 0, 0]),
    ...Array.from({ length: N }, (_, i) => at(blade, [140, 0, 0], deg(i))),
    at(blade, [-20, 0, 0], deg(1)),
    alongX(30, 340, -20),
  ]) as unknown as Shape;
}

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

const quad = (x0: number, y0: number, x1: number, y1: number, z: number): Item => {
  const p = Float64Array.from([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z]);
  // přivrácená strana (v dolů)
  const net = netOf(p, Uint32Array.from([0, 2, 1, 0, 3, 2]));
  return { lo: [x0, y0, z], hi: [x1, y1, z], tol: 0.01, net: () => net, points: () => p };
};
describe("jistota zakrytí (bez jádra)", () => {
  it("za deskou, před deskou, přes okraj a ve skulině mezi deskami", () => {
    const wall = quad(0, 0, 100, 100, 50);
    expect([...hiddenItems([wall, quad(10, 10, 20, 20, 0), quad(10, 10, 20, 20, 90), quad(90, 10, 101, 20, 0), quad(0, 0, 1, 1, 0)])]).toEqual([0, 1, 0, 0, 0]);
    // dvě desky vedle sebe se skulinou 0,01: součást pod ní se nevynechá
    expect([...hiddenItems([quad(0, 0, 50, 100, 50), quad(50.01, 0, 100, 100, 50), quad(45, 40, 55, 50, 0), quad(5, 5, 15, 15, 0)])]).toEqual([0, 0, 0, 1]);
  });
  it("odvrácená plocha nezakrývá a sousedé přes hranu se najdou i u zdvojených bodů", () => {
    const w = quad(0, 0, 100, 100, 50);
    const back = netOf(w.points(), Uint32Array.from([0, 1, 2, 0, 2, 3]));
    expect([...hiddenItems([{ ...w, net: () => back }, quad(10, 10, 20, 20, 0)])]).toEqual([0, 0]);
    const n = netOf([0, 0, 0, 1, 0, 0, 1, 1, 0, /* tytéž body podruhé */ 0, 0, 0, 1, 1, 0, 0, 1, 0], Uint32Array.from([0, 1, 2, 3, 4, 5]));
    expect([...n.near]).toEqual([-1, -1, 1, 0, -1, -1]);
    expect(n.closed).toBe(false);
  });
  it("dvě plochy přesně na sobě (čtyři stěny u jedné hrany) neplatí za sousedy, povrch je ale uzavřený", () => {
    /** krychle od x0 do x1 jako dvanáct trojúhelníků ven */
    const cube = (x0: number, x1: number, o: number) => ({ v: [0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => [k & 1 ? x1 : x0, k & 2 ? 1 : 0, k & 4 ? 1 : 0]), t: [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5].map((k) => k + o) });
    const [a, b] = [cube(0, 1, 0), cube(1, 2, 8)];
    expect(netOf(a.v, Uint32Array.from(a.t))).toMatchObject({ closed: true });
    expect([...netOf(a.v, Uint32Array.from(a.t)).near]).not.toContain(-1);
    const n = netOf([...a.v, ...b.v], Uint32Array.from([...a.t, ...b.t]));
    expect(n.closed).toBe(true);
    expect([...n.near].filter((x) => x < 0)).toHaveLength(5 * 4); // čtyři hrany a úhlopříčka dotyku, u každé čtyři stěny
    expect([...n.near].every((x, e) => x < 0 || [0, 1, 2].some((q) => n.near[3 * x + q] === Math.floor(e / 3)))).toBe(true);
  });
  it("vnitřní osazení a příruba souvislý plášť nepřeruší", () => {
    // žebřík: plášť z = 100 s přírubou z = 120 uprostřed (boky kolmé), pod ním součást přes celou šířku
    const prof: [number, number][] = [[0, 100], [40, 100], [40, 120], [60, 120], [60, 100], [100, 100]];
    const p = Float64Array.from(prof.flatMap(([x, z]) => [x, 0, z, x, 100, z]));
    const t = Uint32Array.from([0, 1, 2, 3, 4].flatMap((k) => [2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2]));
    const net = netOf(p, t);
    const wall: Item = { lo: [0, 0, 100], hi: [100, 100, 120], tol: 0.01, net: () => net, points: () => p };
    expect([...hiddenItems([wall, quad(30, 30, 70, 70, 0)])]).toEqual([0, 1]);
  });
});

describe("skříň s věncem lopatek", () => {
  for (const [name, cam] of Object.entries(CAMS))
    it(`${name}: vynechá se jen to, z čeho by nezbyla žádná čára`, () => {
      setBigSolids(3);
      const s = model();
      const occ = occsOf(s)!;
      const gone = goneIn(occ, cam);
      setBigSolids(null);
      // sítě těles jsou uzavřené: každý trojúhelník má za každou hranou souseda
      for (const p of new Set(occ.map((o) => o.part))) expect([...netOf(p.mesh!.v, p.mesh!.t).near].filter((x) => x < 0)).toEqual([]);
      // nezávisle: hustá síť bodů ve všech trojúhelnících součásti proti přesnému paprsku k pozorovateli
      const solids = (s as unknown as { solids: Shape[] }).solids;
      const others = (i: number) => r.makeCompound(solids.filter((_, j) => j !== i).map((x) => x.clone())) as unknown as Shape;
      const seen = (i: number): boolean => {
        const m = solids[i].mesh({ tolerance: 0.5, angularTolerance: 0.3 });
        const rest = others(i).mesh({ tolerance: 0.05, angularTolerance: 0.1 });
        const V = rest.vertices;
        const up = [cam.d[1] * cam.x[2] - cam.d[2] * cam.x[1], cam.d[2] * cam.x[0] - cam.d[0] * cam.x[2], cam.d[0] * cam.x[1] - cam.d[1] * cam.x[0]];
        const to = (v: number[], k: number) => [cam.x, up, cam.d].map((a) => a[0] * v[k] + a[1] * v[k + 1] + a[2] * v[k + 2]);
        const P = Array.from({ length: V.length / 3 }, (_, k) => to(V, 3 * k));
        const blocked = (q: number[]) => {
          for (let k = 0; k < rest.triangles.length; k += 3) {
            const [a, b, c] = [0, 1, 2].map((j) => P[rest.triangles[k + j]]);
            const D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
            if (Math.abs(D) < 1e-9) continue;
            const u = ((q[0] - a[0]) * (c[1] - a[1]) - (q[1] - a[1]) * (c[0] - a[0])) / D;
            const w = ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / D;
            if (u < 0 || w < 0 || u + w > 1) continue;
            if (a[2] + u * (b[2] - a[2]) + w * (c[2] - a[2]) > q[2]) return true;
          }
          return false;
        };
        return Array.from({ length: m.vertices.length / 3 }, (_, k) => to(m.vertices, 3 * k)).some((q) => !blocked(q));
      };
      for (let i = 0; i < occ.length; i++) if (gone[i]) expect([i, seen(i)]).toEqual([i, false]);
      const n = gone.reduce((a, b) => a + b, 0);
      if (name === "front") expect(n).toBeGreaterThanOrEqual(N - 8); // oknem je vidět pár lopatek
      expect(gone[0] + gone[TOP]).toBe(0);
    }, 120_000);

  it("obraz je týž, jako když se promítne všechno", async () => {
    setBigSolids(3);
    const s = model();
    const occ = occsOf(s)!;
    let asked = 0;
    const count: PartView = () => {
      asked++;
      return { vis: { lines: [[[0, 0], [1, 1]]], arcs: [undefined], ents: [] }, hid: null };
    };
    bigView(s, CAMS.front, count, false);
    const gone = goneIn(occ, CAMS.front).reduce((a, b) => a + b, 0);
    expect(asked).toBeLessThanOrEqual(occ.length - gone);
    expect(asked).toBeGreaterThan(1);
    const meta = { name: "S", partNumber: "", material: "", date: "" } as unknown as DrawingMeta;
    const opts = { views: { front: true, top: true, right: true, iso: true }, section: { plane: "XZ", offset: 0 } } as unknown as Parameters<typeof makeDrawing>[2];
    const fast = model();
    const h0 = projectionStats.hlr;
    await warmViews(fast, opts);
    const h1 = projectionStats.hlr;
    const a = makeDrawing(fast, meta, opts);
    expect(projectionStats.hlr).toBe(h1); // i rozříznuté díly jsou připravené předem
    // bez vynechání: žádný díl není v pohledu dost velký
    const all = model();
    const o2 = occsOf(all)!;
    const { skipHidden } = await import("../w27velky/view");
    skipHidden.on = false;
    const b = makeDrawing(all, meta, opts);
    skipHidden.on = true;
    setBigSolids(null);
    expect(o2.length).toBe(occ.length);
    expect(a.svg).toBe(b.svg);
    expect(projectionStats.hlr - h1).toBeGreaterThan(h1 - h0 + 8);
  }, 240_000);
});
