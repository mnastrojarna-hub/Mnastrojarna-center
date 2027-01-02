import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { BVH_MIN, buildBvh, bvhOf, BvhWarm, enableBvhRaycast } from "./ray-bvh";

const key = (h: THREE.Intersection) => `${h.distance.toFixed(6)}|${h.faceIndex}|${h.index}|${h.face?.materialIndex}|${h.face ? [h.face.a, h.face.b, h.face.c].join("-") : ""}|${h.point.toArray().map((v) => v.toFixed(5)).join(",")}`;

function rays(n: number, seed = 7): THREE.Ray[] {
  let x = seed;
  const rnd = () => ((x = (x * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const out: THREE.Ray[] = [];
  for (let i = 0; i < n; i++) {
    const o = new THREE.Vector3(rnd() * 3, rnd() * 3, 8 + rnd());
    const t = new THREE.Vector3(rnd() * 1.2, rnd() * 1.2, rnd() * 1.2);
    out.push(new THREE.Ray(o, t.sub(o).normalize()));
  }
  // osové paprsky (nulové složky směru)
  out.push(new THREE.Ray(new THREE.Vector3(0.1, 0.2, 10), new THREE.Vector3(0, 0, -1)));
  out.push(new THREE.Ray(new THREE.Vector3(10, 0.05, 0.1), new THREE.Vector3(-1, 0, 0)));
  return out;
}

function compare(a: THREE.Object3D, b: THREE.Object3D, threshold = 0.02) {
  const rc = new THREE.Raycaster();
  rc.params.Line = { threshold };
  let hits = 0;
  for (const r of rays(120)) {
    rc.ray.copy(r);
    const ha = rc.intersectObject(a, false).map(key).sort();
    const hb = rc.intersectObject(b, false).map(key).sort();
    expect(hb).toEqual(ha);
    hits += ha.length;
  }
  return hits;
}

describe("BVH raycast komponent sestavy", () => {
  const geo = new THREE.TorusKnotGeometry(1, 0.3, 200, 24);
  it("stejné zásahy jako Mesh.raycast (i s maticí a materiálem z obou stran)", () => {
    expect(geo.index!.count / 3).toBeGreaterThan(BVH_MIN);
    for (const side of [THREE.FrontSide, THREE.DoubleSide, THREE.BackSide]) {
      const m = new THREE.MeshStandardMaterial({ side });
      const a = new THREE.Mesh(geo, m);
      const b = new THREE.Mesh(geo, m);
      for (const o of [a, b]) {
        o.matrixAutoUpdate = false;
        o.matrix.compose(new THREE.Vector3(0.3, -0.2, 0.5), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 0.9, -0.2)), new THREE.Vector3(1, 1, 1));
        o.updateMatrixWorld(true);
      }
      enableBvhRaycast(b);
      expect(compare(a, b)).toBeGreaterThan(20);
      const h = new THREE.Raycaster(new THREE.Vector3(0, 0, 10), new THREE.Vector3(0, 0, -1)).intersectObject(b)[0];
      if (h) expect(h.face && h.barycoord && h.normal).toBeTruthy();
    }
  });
  it("pole materiálů se skupinami (díl s barevnými plochami)", () => {
    const g = geo.clone();
    const n = g.index!.count;
    g.clearGroups();
    g.addGroup(0, Math.floor(n / 9) * 3, 0);
    g.addGroup(Math.floor(n / 9) * 3, Math.floor(n / 9) * 3, 2);
    g.addGroup(Math.floor(n / 9) * 6, n - Math.floor(n / 9) * 6 - 300, 1);
    const mats = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ side: THREE.BackSide })];
    const a = new THREE.Mesh(g, mats);
    const b = new THREE.Mesh(g, mats);
    a.updateMatrixWorld(true);
    b.updateMatrixWorld(true);
    enableBvhRaycast(b);
    expect(compare(a, b)).toBeGreaterThan(20);
  });
  it("stejné zásahy jako LineSegments.raycast", () => {
    const edges = new THREE.EdgesGeometry(geo, 1);
    const idx = new THREE.BufferGeometry();
    // indexovaná varianta (jako hrany z jádra)
    const n = edges.getAttribute("position").count;
    idx.setAttribute("position", edges.getAttribute("position"));
    idx.setIndex([...Array(n).keys()]);
    for (const g of [edges, idx]) {
      expect(n / 2).toBeGreaterThan(BVH_MIN);
      const m = new THREE.LineBasicMaterial();
      const a = new THREE.LineSegments(g, m);
      const b = new THREE.LineSegments(g, m);
      for (const o of [a, b]) {
        o.matrixAutoUpdate = false;
        o.matrix.makeRotationY(0.7).setPosition(0.2, 0.1, 0);
        o.updateMatrixWorld(true);
      }
      enableBvhRaycast(b);
      expect(compare(a, b, 0.03)).toBeGreaterThan(20);
    }
  });
  it("malé geometrie jdou původní cestou, BVH pokryje všechna primitiva", () => {
    const small = new THREE.BoxGeometry();
    const a = new THREE.Mesh(small, new THREE.MeshBasicMaterial());
    const b = new THREE.Mesh(small, a.material);
    enableBvhRaycast(b);
    a.updateMatrixWorld(true);
    b.updateMatrixWorld(true);
    compare(a, b);
    const bvh = buildBvh(geo, 3)!;
    const seen = new Set<number>();
    for (let i = 0; i < bvh.nodes; i++) if (bvh.start[i] >= 0) for (let k = 0; k < bvh.count[i]; k++) seen.add(bvh.prims[bvh.start[i] + k]);
    expect(seen.size).toBe(geo.index!.count / 3);
  });
  it("stavba předem v klidu po kouscích dá totéž co stavba naráz; sdílená geometrie jednou, strop paměti platí", () => {
    const big = new THREE.TorusKnotGeometry(3, 1, 400, 60);
    const small = new THREE.BoxGeometry();
    const objects = [new THREE.Mesh(big), new THREE.Mesh(big), new THREE.Mesh(small)];
    const warm = new BvhWarm();
    warm.plan(objects, 1000);
    expect(warm.pending).toBe(false); // nad strop se nestaví
    warm.plan(objects);
    let steps = 0;
    while (warm.pending && steps++ < 10_000) warm.run(0); // každé volání jen jeden kousek
    expect(steps).toBeGreaterThan(5);
    expect(steps).toBeLessThan(10_000);
    const kept = bvhOf(big, 3)!;
    const once = buildBvh(big, 3)!;
    expect(kept.nodes).toBe(once.nodes);
    expect(kept.prims).toEqual(once.prims);
    expect(kept.box).toEqual(once.box);
    warm.plan(objects);
    expect(warm.pending).toBe(false); // podruhé už není co stavět
    // rozdělanou stavbu dotaz pod kurzorem dokončí
    const half = new THREE.TorusKnotGeometry(3, 1, 400, 60);
    warm.plan([new THREE.Mesh(half)]);
    warm.run(0);
    expect(bvhOf(half, 3)!.prims).toEqual(once.prims);
  });
  it("dotaz na velký díl bez hierarchie ji nestaví naráz (na mobilu čtvrt vteřiny), výsledek je stejný a v klidu se dostaví první", () => {
    const big = new THREE.TorusKnotGeometry(3, 1, 600, 40);
    const warm = new BvhWarm();
    const [a, b] = [new THREE.Mesh(big, new THREE.MeshBasicMaterial()), new THREE.Mesh(big, new THREE.MeshBasicMaterial())];
    enableBvhRaycast(b);
    compare(a, b);
    expect(warm.pending).toBe(true); // čeká na klid, při dotazu se nestavělo
    while (warm.pending) warm.run(5);
    compare(a, b);
    expect(warm.pending).toBe(false);
    warm.dispose();
  });
});
