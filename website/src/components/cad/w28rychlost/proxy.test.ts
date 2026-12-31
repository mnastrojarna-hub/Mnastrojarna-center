import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { lightEdges, lightMesh } from "./proxy";

describe("lehký zástupný objekt", () => {
  const box = new THREE.BoxGeometry(10, 10, 10);
  const line = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0, 10, 0, 0]), 3));
  const at = (x: number) => new THREE.Matrix4().makeTranslation(x, 0, 0);
  it("paprsek ho najde na jeho místě a objekty se neovlivňují", () => {
    const a = lightMesh(box, new THREE.MeshBasicMaterial(), at(0), { id: "a" });
    const b = lightMesh(box, new THREE.MeshBasicMaterial(), at(100), { id: "b" });
    b.layers.set(1);
    b.visible = false;
    expect([a.isMesh, a.layers.mask, a.visible, b.layers.mask, b.visible]).toEqual([true, 1, true, 2, false]);
    const ray = new THREE.Raycaster(new THREE.Vector3(100, 0, 50), new THREE.Vector3(0, 0, -1));
    ray.layers.enableAll();
    const hits = ray.intersectObjects([a, b]);
    expect(hits[0].object).toBe(b);
    expect(hits[0].point.toArray()).toEqual([100, 0, 5]);
  });
  it("hrany totéž a posun matice platí hned", () => {
    const e = lightEdges(line, new THREE.LineBasicMaterial(), at(0), { id: "e" });
    const g = new THREE.Group();
    e.parent = g;
    e.matrix.copy(at(50));
    e.matrixWorldNeedsUpdate = true;
    e.updateMatrixWorld();
    const ray = new THREE.Raycaster(new THREE.Vector3(55, 0.1, 50), new THREE.Vector3(0, 0, -1));
    expect(e.isLineSegments).toBe(true);
    expect(ray.intersectObject(e)[0].object).toBe(e);
  });
});
