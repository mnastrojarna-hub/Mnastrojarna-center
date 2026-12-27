import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { wholeSeen } from "./whole-view";

const cam = (d: number, aspect = 1) => {
  const c = new THREE.PerspectiveCamera(40, aspect, 0.1, 1e4);
  c.position.set(0, -d, 0);
  c.up.set(0, 0, 1);
  c.lookAt(0, 0, 0);
  c.updateProjectionMatrix();
  return c;
};
const box = (h: number) => new THREE.Box3(new THREE.Vector3(-20, -20, -h / 2), new THREE.Vector3(20, 20, h / 2));

describe("wholeSeen", () => {
  it("rozezná celý díl, díl přes okraj a prázdný model", () => {
    expect(wholeSeen(cam(200), box(40))).toBe(true);
    expect(wholeSeen(cam(200), box(400))).toBe(false);
    expect(wholeSeen(cam(30), box(40))).toBe(false);
    expect(wholeSeen(cam(200), new THREE.Box3())).toBe(false);
  });
});
