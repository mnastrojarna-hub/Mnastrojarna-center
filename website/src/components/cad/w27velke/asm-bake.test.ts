/** Předpočítané vrcholy sestavy: nic nechybí, nic se nepohnulo, a kreslení po dílech zůstává. */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { REST } from "@/cad/w26vykon/draw-levels";
import { AsmBatcher, type BatchItem } from "../asm-batch";
import { cacheOrder, SlotBake, type BakePart } from "./asm-bake";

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
      const s = v.map((i) => key(at(geo, "position", i).applyMatrix4(mx)) + key(at(geo, "normal", i).applyMatrix3(new THREE.Matrix3().setFromMatrix4(mx))));
      const k = s.indexOf([...s].sort()[0]);
      return [s[k], s[(k + 1) % 3], s[(k + 2) % 3]].join(" ");
    }).sort();
    for (const k of [0, 1]) expect(list(b.geo!, b.range.start[k] / 4, b.range.count[k], new THREE.Matrix4())).toEqual(list(g, 0, g.getIndex()!.count, parts[k].matrix));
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
  const face = (b: AsmBatcher) => b.group.children.find((x) => x.name.startsWith("asm-batch-faces")) as THREE.BatchedMesh & { _multiDrawCount: number };
  it("jen když je zapnuté; kreslí stejný počet dílů, vyjmutý (vybraný) díl vynechá", () => {
    const off = new AsmBatcher();
    off.update(items(), style);
    expect(off.bakePending).toBe(false);
    const b = new AsmBatcher();
    b.bakeOn = true;
    const l = items();
    b.update(l, style);
    expect(b.bakeStep(b.changedAt + 10, 100)).toBe(false); // ještě se může měnit
    b.prepare(cam, 800);
    expect(face(b).geometry.getAttribute("bakeId")).toBeUndefined();
    bake(b);
    expect(face(b).geometry.getAttribute("bakeId")).toBeDefined();
    expect(b.drawn.full).toBe(12);
    b.solo(l[3].faceProxy!, true);
    b.prepare(cam, 800);
    expect(face(b)._multiDrawCount).toBe(11);
  });
  it("změna barvy předpočítané nechá, posun nebo jiný díl je udělá znovu", () => {
    const b = new AsmBatcher();
    b.bakeOn = true;
    b.update(items(), style);
    bake(b);
    const geo = face(b).geometry;
    b.update(items(() => ({ faceColor: new THREE.Color(0x2563eb) })), style);
    expect(b.bakePending).toBe(false);
    b.prepare(cam, 800);
    expect(face(b).geometry).toBe(geo);
    b.update(items((i) => (i === 2 ? { matrix: new THREE.Matrix4().makeTranslation(1, 50, 0) } : {})), style);
    b.prepare(cam, 800);
    expect(face(b).geometry.getAttribute("bakeId")).toBeUndefined(); // do hotového výpočtu se kreslí postaru, správně
    bake(b);
    expect(face(b).geometry).not.toBe(geo);
    expect(b.drawn.full).toBe(12);
    b.update(items((i) => ({ faceAlpha: i % 2 ? 0.4 : 1 })), style);
    bake(b);
    expect(b.drawn.full).toBe(12);
    b.dispose();
  });
});
