import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { balance, CPU_LEVELS, CpuServer, CpuTuner, F_OPEN, readItems, ROW } from "./protocol";
import { facePaint } from "@/components/cad/w27velke/cpu-paint";
import { CpuRaster, type CpuGeo, type CpuItem, type CpuView } from "./raster";

/** krychle o hraně 2 se středem v počátku, hrany jako úsečky */
const cube = (): CpuGeo => {
  const g = new THREE.BoxGeometry(2, 2, 2);
  return { pos: g.getAttribute("position").array as Float32Array, nrm: g.getAttribute("normal").array as Float32Array, idx: Uint32Array.from(g.getIndex()!.array), lines: new THREE.EdgesGeometry(g).getAttribute("position").array as Float32Array, lod: null };
};
const at = (x: number, y: number, z: number, o: Partial<CpuItem> = {}, sx = 1, s = 1): CpuItem => ({
  geo: 1,
  m: new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeScale(sx * s, s, s)).elements,
  s: [x, y, z, 1.7321 * s],
  c: [0.5, 0.5, 0.5],
  a: 1,
  e: null,
  ea: 1,
  ...o,
});
const view = (o: Partial<CpuView> = {}, ortho = false, w = 160, h = 120): CpuView => {
  const cam = ortho ? new THREE.OrthographicCamera(-8, 8, 6, -6, -100, 100) : new THREE.PerspectiveCamera(40, w / h, 0.05, 500);
  cam.up.set(0, 0, 1);
  cam.position.set(6, -14, 8);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  const vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements;
  return { w, h, vp, eye: cam.position.toArray(), fwd: cam.getWorldDirection(new THREE.Vector3()).toArray(), persp: !ortho, k: (cam.projectionMatrix.elements[5] * h) / 2, near: ortho ? 0 : 0.05, light: [0.3, -0.7, 0.6], lod: 0, edge: 0, cull: 0, clip: null, ...o };
};
const draw = (items: CpuItem[], v = view(), y0 = 0, y1 = v.h): { px: Uint32Array; r: CpuRaster } => {
  const r = new CpuRaster();
  r.geos.set(1, cube());
  r.items = items;
  const px = new Uint32Array(v.w * (y1 - y0));
  r.render(v, y0, y1, px);
  return { px, r };
};
const ink = (p: Uint32Array) => p.reduce((n, x) => n + (x >>> 24 ? 1 : 0), 0);
const RED: Partial<CpuItem> = { c: [1, 0, 0], flat: true };
const red = (p: Uint32Array) => p.reduce((n, x) => n + ((x & 255) > 150 && ((x >> 8) & 255) < 90 && x >>> 24 ? 1 : 0), 0);

describe("rasterizér 3D okna bez grafické karty", () => {
  it("krychle zakryje tolik bodů jako její průmět (perspektiva i pravoúhle, i zrcadlená)", () => {
    for (const ortho of [false, true])
      for (const mirror of [1, -1]) {
        const v = view({}, ortho);
        const { px } = draw([at(0, 0, 0, {}, mirror)], v);
        const p = new THREE.Vector4();
        const c = cube().pos;
        const pts: [number, number][] = [];
        for (let i = 0; i < c.length; i += 3) {
          p.set(c[i], c[i + 1], c[i + 2], 1).applyMatrix4(new THREE.Matrix4().fromArray(v.vp as number[]));
          pts.push([(p.x / p.w / 2 + 0.5) * v.w, (0.5 - p.y / p.w / 2) * v.h]);
        }
        const hull = THREE.ShapeUtils.area(convex(pts).map(([x, y]) => new THREE.Vector2(x, y)));
        expect(Math.abs(ink(px) - Math.abs(hull))).toBeLessThan(Math.abs(hull) * 0.04);
      }
  });

  it("díl s obarvenou plochou: ta plocha má svou barvu, ostatní barvu dílu (i při ořezu)", () => {
    const g = cube();
    const rgb = new Float32Array(g.pos.length).fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)); // modrý díl
    for (let i = 16; i < 20; i++) rgb.set([1, 0, 0], i * 3); // plocha −Z krychle BoxGeometry je 20–23, +Z 16–19 (vidět shora)
    g.paint = facePaint(rgb, g.idx);
    expect(g.paint!.colors).toHaveLength(2);
    for (const clip of [null, [0, 0, -1, 0.9] as [number, number, number, number]]) {
      const v = view({ clip });
      const r = new CpuRaster();
      r.geos.set(1, g);
      r.items = [at(0, 0, 0, { c: [1, 1, 1], flat: true })];
      const px = new Uint32Array(v.w * v.h);
      r.render(v, 0, v.h, px);
      const blue = px.reduce((n, x) => n + (((x >> 16) & 255) > 150 && (x & 255) < 90 ? 1 : 0), 0);
      const all = px.reduce((n, x) => n + (x >>> 24 ? 1 : 0), 0);
      const hot = px.reduce((n, x) => n + ((x & 255) > 150 && ((x >> 16) & 255) < 90 ? 1 : 0), 0);
      expect(blue).toBeGreaterThan(200);
      expect(blue + hot).toBe(all); // nic bílého
      if (!clip) expect(hot).toBeGreaterThan(100);
      else expect(hot).toBe(0); // víko je uříznuté
    }
  });

  it("pruhy dají přesně tentýž obraz jako celek", () => {
    const rnd = mulberry(5);
    const items = Array.from({ length: 80 }, () => at(rnd() * 8 - 4, rnd() * 8 - 4, rnd() * 6 - 3, { e: [0, 0, 0], a: rnd() < 0.15 ? 0.5 : 1 }, 1, 0.2 + rnd() * 0.7));
    const v = view();
    const whole = draw(items, v).px;
    const parts = [draw(items, v, 0, 37).px, draw(items, v, 37, 71).px, draw(items, v, 71, 120).px].flatMap((x) => [...x]);
    let diff = 0;
    whole.forEach((x, i) => (diff += x !== parts[i] ? 1 : 0));
    expect(diff).toBeLessThan(whole.length * 0.001); // pořadí průhledných a zaokrouhlení hloubky na hraně
  });

  it("přeskakování zakrytých dílů nikdy nevynechá viditelný díl", () => {
    const rnd = mulberry(11);
    for (let k = 0; k < 6; k++) {
      const items = Array.from({ length: 1500 }, () => at(rnd() * 10 - 5, rnd() * 10 - 5, rnd() * 8 - 4, { c: [rnd(), rnd(), rnd()], flat: true }, 1, 0.1 + rnd() * 0.9));
      const v = view({}, k % 2 === 1);
      const { px, r } = draw(items, v);
      expect(r.stats.hidden).toBeGreaterThan(50);
      // bez vynechávání: po stovkách do společné hloubky nejde, proto druhý rasterizér s vypnutým odhadem
      const all = new CpuRaster();
      all.geos.set(1, cube());
      all.items = items;
      (all as unknown as { covered: () => boolean }).covered = () => false;
      const ref = new Uint32Array(px.length);
      all.render(v, 0, v.h, ref);
      expect(px.every((x, i) => x === ref[i])).toBe(true);
    }
  });

  it("bližší díl zakryje vzdálenější bez ohledu na pořadí v seznamu", () => {
    const far = at(-3, 7, -4, RED);
    const near = at(0, 0, 0, {}, 1, 2.5);
    expect(red(draw([far]).px)).toBeGreaterThan(50);
    expect(red(draw([far, near]).px)).toBe(red(draw([near, far]).px));
    expect(red(draw([far, near]).px)).toBeLessThan(red(draw([far]).px));
  });

  it("průhledný díl propustí to, co je za ním; skrytý díl s hranami nakreslí jen hrany", () => {
    const back = at(0, 0, 0, RED);
    const glass = at(0, -3, 1, { a: 0.3, c: [0.2, 0.4, 1] }, 1, 2);
    const both = draw([back, glass]).px;
    const alone = draw([back]).px;
    let mixed = 0;
    alone.forEach((x, i) => (mixed += x >>> 24 && both[i] !== x && (both[i] & 255) > 100 ? 1 : 0));
    expect(mixed).toBeGreaterThan(ink(alone) * 0.8);
    const wire = ink(draw([at(0, 0, 0, { c: null, e: [0, 0, 0] })]).px);
    expect(wire).toBeGreaterThan(50);
    expect(wire).toBeLessThan(ink(alone) * 0.6);
  });

  it("řez: polovina zmizí a díl vypadá plný (barva čela), otevřená plocha čelo nemá", () => {
    // řez svislou rovinou x = 0, zůstane x < 0; kamera vidí z x > 0 dovnitř
    const v = view({ clip: [-1, 0, 0, 0] });
    const cap: [number, number, number] = [0, 1, 0];
    const green = (p: Uint32Array) => p.reduce((n, x) => n + (((x >> 8) & 255) > 200 && (x & 255) < 60 ? 1 : 0), 0);
    const cut = draw([at(0, 0, 0, { cap })], v).px;
    expect(ink(cut)).toBeLessThan(ink(draw([at(0, 0, 0)]).px));
    expect(green(cut)).toBeGreaterThan(80);
    expect(green(draw([at(0, 0, 0, { cap, open: true })], v).px)).toBe(0);
    expect(ink(draw([at(3, 0, 0, { cap })], v).px)).toBe(0);
  });

  it("kamera uvnitř dílu nespadne a kreslí vnitřek otevřené plochy", () => {
    const v = view();
    expect(() => draw([at(6, -14, 8, {}, 1, 3), at(6, -14, 8, { open: true }, 1, 2)], v)).not.toThrow();
    expect(ink(draw([at(6, -14, 8, { open: true }, 1, 3)], v).px)).toBe(v.w * v.h);
  });
});

describe("vlákno: pruh obrazu a vyhlazení", () => {
  const server = () => {
    const s = new CpuServer();
    s.handle({ t: "geo", id: 1, geo: cube() });
    const rows = new Float32Array(ROW);
    const it = at(0, 0, 0);
    rows.set(it.m as number[], 0);
    rows.set([...it.s, 0.5, 0.5, 0.5, 1, 0, 0, 0, -1, 0, 0, 1, -1, 0, 0, F_OPEN], 16);
    s.handle({ t: "items", rows, geo: Int32Array.of(1) });
    return s;
  };
  it("řádek pole se přečte zpět na díl", () => {
    const [it] = server().r.items;
    expect(it).toMatchObject({ geo: 1, a: 1, e: null, open: true, flat: false });
    expect(it.cap).toBeUndefined();
    expect(readItems(new Float32Array(0), new Int32Array(0))).toEqual([]);
  });
  it("čtyři vzorky dají krytí 0–255 na okraji a plné uvnitř; obraz přijde až s posledním", () => {
    const s = server();
    const v = view();
    const j = [[-0.125, -0.375], [0.375, -0.125], [-0.375, 0.125], [0.125, 0.375]];
    const got = j.map(([jx, jy], at) => s.handle({ t: "view", n: 1, v: { ...v, jx, jy }, y0: 0, y1: v.h, at, of: 4 })!);
    expect(got.map((g) => !!g.buf)).toEqual([false, false, false, true]);
    const px = new Uint32Array(got[3].buf!);
    const al = new Set([...px].map((x) => x >>> 24));
    expect(al.has(0) && al.has(255)).toBe(true);
    expect([...al].some((a) => a > 0 && a < 255)).toBe(true);
    expect(px[(v.h >> 1) * v.w + (v.w >> 1)] >>> 24).toBe(255);
  });
});

describe("řízení", () => {
  it("rozdělení řádků: součet sedí, pomalejší vlákno dostane méně", () => {
    expect(balance([], [1, 1, 1], 300)).toEqual([0, 100, 200, 300]);
    let c = [0, 100, 200, 300];
    for (let i = 0; i < 10; i++) c = balance(c, [5, 40, 5], 300);
    expect(c[0]).toBe(0);
    expect(c[3]).toBe(300);
    expect(c[2] - c[1]).toBeLessThan(70);
    expect(balance(c, [0.1, 900, 0.1], 300).every((y, i, a) => !i || y - a[i - 1] >= 8)).toBe(true);
  });
  it("stupeň: jediný zdržený snímek obraz nezhorší, trvale pomalý stroj ano – rozlišení až nakonec a nejvýš na 0,6", () => {
    const run = (t: CpuTuner, n: number, ms: (i: number) => number) => {
      for (let i = 0; i < n; i++) t.frame(ms(i));
      return t.level;
    };
    expect(run(new CpuTuner(), 200, (i) => (i % 3 ? 60 : 12))).toBeLessThanOrEqual(1);
    expect(run(new CpuTuner(), 200, () => 40)).toBe(CPU_LEVELS.length - 1);
    expect(run(new CpuTuner(), 60, () => 4)).toBe(0);
    expect(CPU_LEVELS.slice(0, 4).every((q) => q.scale === 1)).toBe(true);
    expect(Math.min(...CPU_LEVELS.map((q) => q.scale))).toBeGreaterThanOrEqual(0.6);
    const t = new CpuTuner();
    run(t, 200, () => 40);
    t.rest();
    expect(t.level).toBe(CPU_LEVELS.length - 2); // po zastavení se smí zkusit lepší
  });
});

function mulberry(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function convex(p: [number, number][]): [number, number][] {
  const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (q: [number, number][]) => {
    const h: [number, number][] = [];
    for (const c of q) {
      while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (c[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (c[0] - h[h.length - 2][0]) <= 0) h.pop();
      h.push(c);
    }
    return h.slice(0, -1);
  };
  return [...half(s), ...half([...s].reverse())];
}
