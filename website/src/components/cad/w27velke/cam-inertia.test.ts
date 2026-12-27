/** Dojezd pohledu trvá stejně na rychlém i pomalém stroji. */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { describe, expect, it } from "vitest";
import { CamInertia, COAST_MS, share } from "./cam-inertia";

type Turn = { _rotateLeft: (a: number) => void; _panOffset: THREE.Vector3 };
const setup = () => {
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 1e6);
  cam.position.set(0, 0, 500);
  const c = new OrbitControls(cam);
  const at = () => Math.atan2(cam.position.x, cam.position.z);
  return { cam, c, turn: c as unknown as Turn, i: new CamInertia(c), at };
};
/** táhne 200 ms rychlostí 2 rad/s, pustí a vrací úhel po snímcích od puštění */
const fling = (dt: number) => {
  const { i, turn, at } = setup();
  let t = 1000;
  i.grab();
  for (; t < 1200; t += dt) {
    turn._rotateLeft((-2 * dt) / 1000);
    i.step(t);
  }
  i.release(t - dt);
  const from = t - dt;
  const out: [number, number][] = [[0, at()]];
  for (; t < 2500; t += dt) {
    i.step(t);
    out.push([t - from, at()]);
  }
  return out;
};

describe("dojezd pohledu", () => {
  it.each([7, 16.7, 33, 90, 130, 400])("snímek %f ms: po puštění stojí do 0,3 s nebo hned v dalším snímku", (dt) => {
    const l = fling(dt);
    const end = l[l.length - 1][1];
    const still = l.find(([, a]) => Math.abs(a - end) < 1e-12)!;
    expect(still[0]).toBeLessThanOrEqual(Math.max(300, dt));
    expect(end).toBeGreaterThan(0.35); // celý pohyb se provedl, nic se neztratilo
  });
  it("na rychlém stroji plynule: krok se jen zmenšuje a poslední není vidět", () => {
    const l = fling(16.7).map((x) => x[1]);
    const d = l.slice(1).map((a, k) => a - l[k]).filter((x) => x > 1e-12);
    expect(d.length).toBeGreaterThanOrEqual(6);
    for (let k = 1; k < d.length - 1; k++) expect(d[k]).toBeLessThan(d[k - 1]);
    expect(d[d.length - 1]).toBeLessThan(0.004);
  });
  it("poloha v čase nezávisí na počtu snímků", () => {
    expect((1 - share(10)) ** 5).toBeCloseTo(1 - share(50), 10);
    expect(share(150)).toBe(1);
    expect(COAST_MS).toBeLessThan(300);
  });
  it("události myši mezi snímky pohled samy nehýbou, nic se neztratí; stop zahodí dojezd", () => {
    const { i, c, turn, at } = setup();
    i.step(1000);
    turn._rotateLeft(-0.5);
    for (let k = 0; k < 20; k++) c.update();
    expect(at()).toBeCloseTo(0, 6);
    i.step(1200);
    expect(at()).toBeCloseTo(0.5, 6);
    turn._rotateLeft(-0.5);
    i.stop();
    i.step(1300);
    expect(at()).toBeCloseTo(0.5, 6);
  });
});
