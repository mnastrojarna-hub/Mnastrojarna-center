/** Předpočítané vrcholy sestavy: nic nechybí, nic se nepohnulo, a kreslení po dílech zůstává. */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { REST } from "@/cad/w26vykon/draw-levels";
import { AsmBatcher, type BatchItem } from "../asm-batch";
import { cacheOrder, SlotBake, type BakePart } from "./asm-bake";
import { runs } from "./asm-pack";

const tris = (ix: ArrayLike<number>) => Array.from({ length: ix.length / 3 }, (_, t) => {
  const v = [ix[t * 3], ix[t * 3 + 1], ix[t * 3 + 2]];
  const k = v.indexOf(Math.min(...v)); // stejná orientace, jiný začátek
  return [v[k], v[(k + 1) % 3], v[(k + 2) % 3]].join();
}).sort();
/** kolikrát se počítá vrchol s mezipamětí posledních 24 */
const misses = (ix: ArrayLike<number>) => {
  const q: number[] = [];
  let n = 0;
  for (let i = 0; i < ix.length; i++) if (!q.includes(ix[i])) (n++, q.push(ix[i]), q.length > 24 && q.shift());
  return n;
};

it("přerovnání zachová všechny trojúhelníky i jejich orientaci a ušetří počítání vrcholů", () => {
  const g = new THREE.TorusKnotGeometry(10, 3, 80, 12);
  const ix = Array.from(g.getIndex()!.array);
  // náhodné pořadí jako z tvarovacího jádra
  const t = Array.from({ length: ix.length / 3 }, (_, k) => ix.slice(k * 3, k * 3 + 3)).map((v, k) => ({ v, r: (k * 7919) % 1009 })).sort((a, b) => a.r - b.r).flatMap((x) => x.v);
  const o = cacheOrder(t, g.getAttribute("position").count);
  expect(tris(o)).toEqual(tris(t));
  expect(misses(o)).toBeLessThan(misses(t) * 0.5);
  expect(cacheOrder([], 0).length).toBe(0);
});

const m = new THREE.Matrix4().compose(new THREE.Vector3(5, -7, 11), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 1.1, -0.3)), new THREE.Vector3(1, 1, 1));
const mirror = new THREE.Matrix4().makeScale(-1, 1, 1).premultiply(m);
const line = () => new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 2, 0, 5, 5, 5, 6, 6, 6]), 3));

describe("předpočítaná dávka", () => {
  it("každý trojúhelník leží tam, kam ho dala matice dílu (i zrcadlený), se stejnou normálou", () => {
    const g = new THREE.CylinderGeometry(3, 2, 9, 14);
    const parts: BakePart[] = [m, mirror].map((matrix, id) => ({ geo: g, lod: null, matrix, id }));
    const b = new SlotBake(parts, false, false);
    while (!b.step(0));
    const at = (geo: THREE.BufferGeometry, name: string, i: number) => new THREE.Vector3().fromBufferAttribute(geo.getAttribute(name) as THREE.BufferAttribute, i);
    const key = (v: THREE.Vector3) => v.toArray().map((x) => (Math.round(x * 1e4) / 1e4 + 0).toFixed(3)).join();
    const list = (geo: THREE.BufferGeometry, from: number, n: number, mx: THREE.Matrix4) => Array.from({ length: n / 3 }, (_, t) => {
      const v = [0, 1, 2].map((j) => geo.getIndex()!.getX(from + t * 3 + j));
      const s = v.map((i) => ({ p: key(at(geo, "position", i).applyMatrix4(mx)), n: at(geo, "normal", i).applyMatrix3(new THREE.Matrix3().setFromMatrix4(mx)).toArray() }));
      const k = s.map((x) => x.p).indexOf(s.map((x) => x.p).sort()[0]);
      const o = [s[k], s[(k + 1) % 3], s[(k + 2) % 3]];
      return { p: o.map((x) => x.p).join(" "), n: o.flatMap((x) => x.n) };
    }).sort((x, y) => (x.p < y.p ? -1 : 1));
    for (const k of [0, 1]) {
      const got = list(b.geo!, b.range.start[k] / 4, b.range.count[k], new THREE.Matrix4());
      const want = list(g, 0, g.getIndex()!.count, parts[k].matrix);
      expect(got.map((x) => x.p)).toEqual(want.map((x) => x.p));
      // normály jsou po 16 bitech
      expect(Math.max(...got.flatMap((x, i) => x.n.map((v, j) => Math.abs(v - want[i].n[j]))))).toBeLessThan(5e-5);
    }
    expect((b.geo!.getAttribute("bakeId") as THREE.BufferAttribute).getX(b.geo!.getIndex()!.getX(b.range.start[1] / 4))).toBe(1);
  });
  it("hrany: společný bod se počítá jednou, úsečky zůstanou", () => {
    const b = new SlotBake([{ geo: line(), lod: null, matrix: new THREE.Matrix4(), id: 0 }], true, false);
    b.step(100);
    expect(Array.from(b.geo!.getIndex()!.array)).toEqual([0, 1, 1, 2, 3, 4]);
    expect(b.geo!.getAttribute("position").count).toBe(5);
  });
});

describe("dávky sestavy", () => {
  const g = new THREE.BoxGeometry(10, 10, 10);
  const e = line();
  const items = (o: (i: number) => Partial<BatchItem> = () => ({})): BatchItem[] => Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, geo: g, edges: e, matrix: new THREE.Matrix4().makeTranslation(i * 20 - 100, 0, 0), faceColor: new THREE.Color(0x999999), faceAlpha: 1, edgeColor: new THREE.Color(0), edgeAlpha: 0.75, faceProxy: new THREE.Mesh(g), edgeProxy: new THREE.LineSegments(e), ...o(i) }));
  const style = { display: "shadedEdges", clipping: [] };
  const cam = new THREE.PerspectiveCamera(30, 1, 1, 5000);
  cam.position.set(0, 0, 900);
  cam.updateMatrixWorld();
  const bake = (b: AsmBatcher) => {
    for (let k = 0; b.bakePending && k < 50; k++) b.bakeStep(b.changedAt + 1000, 100);
    b.quality = REST;
    b.prepare(cam, 800);
  };
  const mesh = (b: AsmBatcher, name: string) => b.group.children.find((x) => x.name.startsWith(name)) as (THREE.BatchedMesh & { _multiDrawCount: number; _colorsTexture: THREE.DataTexture }) | undefined;
  const pack = (b: AsmBatcher) => mesh(b, "asm-pack-faces:o")!;
  const alpha = (b: AsmBatcher) => Array.from({ length: 12 }, (_, k) => (pack(b)._colorsTexture.image.data as unknown as Float32Array)[k * 4 + 3]);
  it("jen když je zapnutá; všechny díly jedním rozsahem, vyjmutý (vybraný) díl v ní zhasne a zase se vrátí", () => {
    const off = new AsmBatcher();
    off.update(items(), style);
    expect(off.bakePending).toBe(false);
    const b = new AsmBatcher();
    b.bakeOn = true;
    const l = items();
    b.update(l, style);
    expect(b.bakeStep(b.changedAt + 10, 100)).toBe(false); // ještě se může měnit
    b.prepare(cam, 800);
    expect(pack(b)).toBeUndefined();
    expect(mesh(b, "asm-batch-faces")!._multiDrawCount).toBe(12);
    bake(b);
    expect(pack(b)._multiDrawCount).toBe(1);
    expect(mesh(b, "asm-batch-faces")!._multiDrawCount).toBe(0); // nic se nekreslí dvakrát
    expect(b.drawn).toMatchObject({ full: 12, triangles: 144 });
    b.solo(l[3].faceProxy!, true);
    b.prepare(cam, 800);
    expect(alpha(b).filter((a) => a < 0)).toHaveLength(1);
    expect(b.drawn.full).toBe(11);
    expect(pack(b)._multiDrawCount).toBeLessThanOrEqual(2);
    b.solo(l[3].faceProxy!, false);
    b.prepare(cam, 800);
    expect(alpha(b)).toEqual(new Array(12).fill(1));
  });
  it("barva, skrytí ani jeden posunutý díl nestaví znovu; posunutý kreslí dávka", () => {
    const b = new AsmBatcher();
    b.bakeOn = true;
    b.update(items(), style);
    bake(b);
    const geo = pack(b).geometry;
    const again = (l: BatchItem[]) => {
      b.update(l, style);
      const wait = b.bakePending;
      b.prepare(cam, 800);
      expect(pack(b).geometry).toBe(geo);
      return wait;
    };
    expect(again(items(() => ({ faceColor: new THREE.Color(0x2563eb) })))).toBe(false);
    expect(Array.from((pack(b)._colorsTexture.image.data as unknown as Float32Array).slice(0, 3))).toEqual(new THREE.Color(0x2563eb).toArray().map(Math.fround));
    expect(again(items().filter((_, i) => i !== 5))).toBe(false); // skrytý díl
    expect(b.drawn.full).toBe(11);
    expect(alpha(b).filter((a) => a < 0)).toHaveLength(1);
    expect(again(items((i) => (i === 2 ? { matrix: new THREE.Matrix4().makeTranslation(1, 50, 0) } : {})))).toBe(false);
    expect(b.drawn.full).toBe(12);
    expect(mesh(b, "asm-batch-faces")!._multiDrawCount).toBe(1);
    // průhledné díly: jiný druh, spojí se zvlášť
    b.update(items((i) => ({ faceAlpha: i % 2 ? 0.4 : 1 })), style);
    b.prepare(cam, 800);
    expect(b.drawn.full).toBe(12);
    // posunutá celá sestava: nová stavba až v klidu, do té doby kreslí dávka
    b.update(items((i) => ({ matrix: new THREE.Matrix4().makeTranslation(i * 20 - 100, 7, 0) })), style);
    expect(b.bakePending).toBe(true);
    b.prepare(cam, 800);
    expect(b.drawn.full).toBe(12);
    bake(b);
    expect(pack(b).geometry).not.toBe(geo);
    expect(b.drawn.full).toBe(12);
    b.dispose();
  });
  it("výběr a najetí svítí přímo ve spojené geometrii (žádný kus navíc); tažený díl zůstane zvlášť", () => {
    const b = new AsmBatcher();
    const l = items((i) => ({ selected: i < 2 }));
    b.bakeOn = true;
    b.update(l, style);
    b.prepare(cam, 800);
    expect(l[0].faceProxy!.layers.isEnabled(0)).toBe(true); // ještě není spojeno: vybrané se kreslí zvlášť i s hranami
    expect(l[0].edgeProxy!.layers.isEnabled(0)).toBe(true);
    expect(b.glow(l[5].faceProxy!, 2)).toBe(null);
    bake(b);
    expect(b.drawn.full).toBe(10);
    b.update(l, style);
    b.prepare(cam, 800);
    expect(l[0].faceProxy!.layers.isEnabled(0)).toBe(false);
    expect(l[0].edgeProxy!.layers.isEnabled(0)).toBe(false);
    expect(alpha(b).filter((a) => a === 3)).toHaveLength(2);
    expect(b.glow(l[5].faceProxy!, 2)).toBe(true);
    expect(b.glow(l[5].faceProxy!, 2)).toBe(false);
    expect(alpha(b).filter((a) => a === 5)).toHaveLength(1);
    b.prepare(cam, 800);
    expect(pack(b)._multiDrawCount).toBe(1);
    expect(b.drawn.full).toBe(12);
    b.glow(l[5].faceProxy!, 0);
    b.solo(l[7].faceProxy!, true, true);
    expect(b.glow(l[7].faceProxy!, 1)).toBe(null);
    b.prepare(cam, 800);
    expect(alpha(b).filter((a) => a < 0)).toHaveLength(1);
  });
  it("skrytý díl s novou geometrií z téže sítě se vrátí na své místo; co se nevejde do paměti, kreslí dávka a nestaví se pořád dokola", () => {
    const b = new AsmBatcher();
    const mesh1 = {};
    b.bakeOn = true;
    b.update(items(() => ({ src: mesh1 })), style);
    bake(b);
    const geo = pack(b).geometry;
    b.update(items(() => ({ src: mesh1 })).slice(6), style);
    b.update(items(() => ({ src: mesh1, geo: new THREE.BoxGeometry(10, 10, 10) })), style);
    expect(b.bakePending).toBe(false);
    b.prepare(cam, 800);
    expect(pack(b).geometry).toBe(geo);
    expect(b.drawn.full).toBe(12);
    const small = new AsmBatcher();
    small.bakeOn = true;
    small.packMaxV = 24 * 3;
    small.update(items(), style);
    bake(small);
    expect(small.drawn.full).toBe(12);
    expect(mesh(small, "asm-batch-faces")!._multiDrawCount).toBe(9);
    small.update(items(), style);
    expect(small.bakePending).toBe(false);
  });
  it("rozsahy: sousední díly spojí, nad limit přes nejlevnější mezeru, přes zakázaný díl nikdy", () => {
    const w = [1, 1, 0, 1, 0, 0, 1, 1, 0, 1];
    const cost = [1, 1, 9, 1, 1, 1, 1, 1, 5, 1];
    const go = (max: number, bar: (k: number) => boolean = () => false) => runs(10, (k) => !!w[k], bar, cost, max);
    expect(go(9)).toEqual([[0, 1], [3, 3], [6, 7], [9, 9]]);
    expect(go(3)).toEqual([[0, 1], [3, 7], [9, 9]]);
    expect(go(1)).toEqual([[0, 9]]);
    expect(go(1, (k) => k === 2)).toEqual([[0, 1], [3, 9]]);
  });
  it("kousek po kousku: hrubší sítě leží za plnými, díl bez hrubší sítě tam místo nemá", () => {
    const lod = new THREE.BoxGeometry(9, 9, 9);
    const b = new SlotBake([{ geo: g, lod, matrix: m, id: 0 }, { geo: g, lod: null, matrix: m, id: 1 }, { geo: g, lod, matrix: m, id: 2 }], false, false);
    let n = 0;
    while (!b.step(0)) n++;
    expect(n).toBeGreaterThan(1);
    expect([...b.range.start]).toEqual([0, 144, 288]);
    expect([...b.range.lStart]).toEqual([432, 576, 576]);
    expect([...b.range.lCount]).toEqual([36, 0, 36]);
  });
});
