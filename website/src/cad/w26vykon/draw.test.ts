// Vlna 26 (A3, A4): hrubší síť dílu, volba podrobnosti podle velikosti na obrazovce, řízení plynulosti a předvýběr pod kurzorem.
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { BIG_TRIS, HUGE_TRIS, levelsOf, LoadTuner, MotionTuner, MOTION, MOTION_LIGHT, REST, REST_HUGE } from "./draw-levels";
import { simplifyMesh } from "./mesh-lod";
import { nearRay } from "./near-ray";

const meshOf = (g: THREE.BufferGeometry) => ({ vertices: g.getAttribute("position").array as Float32Array, normals: g.getAttribute("normal").array as Float32Array, triangles: new Uint32Array(g.getIndex()!.array) });

describe("hrubší síť dílu (A4)", () => {
  it("koule: zlomek trojúhelníků, obálka i orientace normál zůstanou", () => {
    const m = meshOf(new THREE.SphereGeometry(50, 96, 64));
    const l = simplifyMesh(m)!;
    expect(l.triangles.length).toBeLessThan(m.triangles.length * 0.2);
    let max = 0;
    let inward = 0;
    for (let i = 0; i < l.vertices.length; i += 3) {
      const [x, y, z] = l.vertices.slice(i, i + 3);
      max = Math.max(max, Math.hypot(x, y, z));
      if (x * l.normals[i] + y * l.normals[i + 1] + z * l.normals[i + 2] < 0) inward++;
    }
    expect(max).toBeGreaterThan(44);
    expect(max).toBeLessThanOrEqual(50.01);
    expect(inward).toBe(0);
    expect(Math.max(...l.triangles)).toBeLessThan(l.vertices.length / 3);
  });
  it("jednoduchý díl (kvádr) a prázdná síť hrubší síť nemají", () => {
    expect(simplifyMesh(meshOf(new THREE.BoxGeometry(10, 10, 10)))).toBeNull();
    expect(simplifyMesh({ vertices: new Float32Array(0), normals: new Float32Array(0), triangles: new Uint32Array(0) })).toBeNull();
  });
});

describe("volba podrobnosti", () => {
  const cam = new THREE.PerspectiveCamera(45, 1, 1, 1e6);
  cam.position.set(0, 0, 1000);
  cam.updateMatrixWorld(true);
  const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const view = { planes: f.planes.flatMap((p) => [p.normal.x, p.normal.y, p.normal.z, p.constant]), eye: [0, 0, 1000] as [number, number, number], k: (cam.projectionMatrix.elements[5] * 800) / 2, persp: true };
  const run = (c: number[], r: number[], q = MOTION[1], lod = 1) => {
    const out = new Uint8Array(r.length);
    levelsOf(r.length, new Float32Array(c), new Float32Array(r), new Uint8Array(r.length).fill(lod), view, q, out);
    return [...out];
  };
  it("velký = plná, střední = hrubší, malý = obálka, drobný a mimo pohled = nic; v klidu vše plné", () => {
    const c = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5000, 0];
    const r = [300, 50, 4, 0.5, 300];
    expect(run(c, r)).toEqual([0, 1, 2, 3, 3]);
    expect(run(c, r, REST)).toEqual([0, 0, 0, 0, 3]);
    expect(run(c, r, MOTION[1], 0)).toEqual([0, 0, 2, 3, 3]); // bez hrubší sítě zůstává plná
  });
  it("odlehčení (VS27-03): v pohybu jen největší díly, ze stejných vždy tytéž", () => {
    const n = 5000;
    const c = Array.from({ length: n * 3 }, () => 0);
    const r = Array.from({ length: n }, (_, i) => (i < 40 ? 100 : 5));
    const q = { ...MOTION[1], keep: 600 };
    const a = run(c, r, q);
    expect(a.slice(0, 40).every((l) => l !== 3)).toBe(true);
    const shown = a.filter((l) => l !== 3).length;
    expect(shown).toBeGreaterThan(560);
    expect(shown).toBeLessThan(640);
    expect(run(c, r, q)).toEqual(a);
    expect(run(c.slice(0, 1500), r.slice(0, 500), q).every((l) => l !== 3)).toBe(true); // malá sestava celá
  });
  it("kamera uvnitř obalové koule dílu = plná síť", () => expect(run([0, 0, 900], [400])).toEqual([0]));
});

describe("řízení plynulosti", () => {
  it("díl a malá sestava se při otáčení nezjednodušují ani na pomalé kartě; velká sestava jen drobné díly", () => {
    const t = new MotionTuner();
    t.reset(1000);
    for (let i = 0; i < 30; i++) t.frame(80);
    expect(t.level).toBe(0);
    expect(t.quality(true, 1000)).toEqual(REST);
    t.reset(BIG_TRIS);
    for (let i = 0; i < 30; i++) t.frame(80);
    expect(t.level).toBe(2);
    expect(t.quality(false, BIG_TRIS)).toEqual(REST);
    expect(t.quality(true, BIG_TRIS)).toEqual(MOTION[1]);
    // rychlé snímky v naučeném stupni ho nevracejí tam, kde to prokazatelně nestačilo
    for (let i = 0; i < 100; i++) t.frame(8);
    expect(t.level).toBe(2);
  });
  it("velká sestava začne prvním stupněm; rychlá karta se po pár snímcích vrátí na plnou kvalitu", () => {
    const t = new MotionTuner();
    t.reset(BIG_TRIS);
    expect(t.level).toBe(1);
    for (let i = 0; i < 9; i++) t.frame(8);
    expect(t.level).toBe(0);
    t.reset(HUGE_TRIS);
    expect(t.level).toBe(2);
    expect(t.quality(false, HUGE_TRIS)).toEqual(REST_HUGE);
  });
  it("odlehčení jen v pohybu, malá sestava začíná plně; na rychlé kartě se díly vrátí", () => {
    const t = new MotionTuner();
    t.light = true;
    t.reset(1000);
    expect(t.quality(true, 1000)).toEqual(REST);
    t.reset(HUGE_TRIS);
    expect(t.quality(true, HUGE_TRIS)).toEqual(MOTION_LIGHT[2]);
    expect(t.quality(false, HUGE_TRIS)).toEqual(REST_HUGE);
    for (let i = 0; i < 9; i++) t.frame(80);
    expect(t.quality(true, HUGE_TRIS).keep).toBe(150);
    t.reset(HUGE_TRIS);
    for (let i = 0; i < 9; i++) t.frame(8);
    expect(t.quality(true, HUGE_TRIS).keep).toBeUndefined();
  });
});

it("předvýběr pod kurzorem: jen koule u paprsku, rezerva roste se vzdáleností", () => {
  const c = new Float32Array([0, 0, 0, 30, 0, 0, 0, 0, 2000, 0, 0, -5000]);
  const r = new Float32Array([5, 5, 5, 5]);
  const ray = { origin: { x: 0, y: 0, z: 1000 }, direction: { x: 0, y: 0, z: -1 } };
  expect(nearRay(4, c, r, ray)).toEqual([0, 3]); // 30 mm vedle ne, za kamerou ne
  expect(nearRay(4, c, r, ray, 26)).toEqual([0, 1, 3]);
  expect(nearRay(4, c, r, { ...ray, origin: { x: 0, y: 20, z: 1000 } }, 0, 0.003)).toEqual([3]);
});

it("při načítání se na pomalém kreslení ukazují jen největší díly; rychlá karta a malá sestava nic nepozná (vlna 27)", () => {
  const t = new LoadTuner();
  t.frame(400, 20);
  t.frame(10, 500);
  expect(t.quality(REST)).toBe(REST);
  t.frame(400, 240);
  expect(t.quality(REST)).toEqual({ ...REST, keep: 100 });
  t.frame(100, 40); // rychlejší snímek počet nevrací – obraz by blikal
  t.frame(100, 600);
  expect(t.quality(REST).keep).toBe(60);
  t.reset();
  expect(t.quality(REST)).toBe(REST);
});
it("zapnuté odlehčení platí i u menší sestavy, která se sama nezjednodušuje (VS27-03)", () => {
  const t = new MotionTuner();
  t.reset(100_000);
  for (let i = 0; i < 20; i++) t.frame(200);
  expect(t.level).toBe(0);
  t.light = true;
  t.reset(100_000);
  expect(t.quality(true, 100_000)).toBe(REST);
  for (let i = 0; i < 20; i++) t.frame(200);
  expect(t.quality(true, 100_000).keep).toBe(150);
  expect(t.quality(false, 100_000)).toBe(REST);
});
