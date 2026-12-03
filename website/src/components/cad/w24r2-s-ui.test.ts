/** Vlna 24, kolo 2, stopa s – části 3D okna testovatelné bez WebGL. */
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { fatEdgeOverlay } from "./section-cap-gl";

describe("SETV-014: silné hrany ve WebGL", () => {
  it("široké úsečky z geometrie hran: stejné úsečky, tloušťka v px, nevybírají se", () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 10, 0, 0, 10, 0, 0, 10, 5, 0], 3));
    const clip = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const l = fatEdgeOverlay(g, { color: 0x1b2430, opacity: 0.9, px: 2.5, clipping: [clip], depthTest: true });
    expect(l.userData.fatEdges).toBe(true);
    expect(l.material.linewidth).toBe(2.5);
    expect(l.material.worldUnits).toBe(false);
    expect(l.material.clippingPlanes).toEqual([clip]);
    const start = l.geometry.getAttribute("instanceStart");
    expect(start.count).toBe(2); // dvě úsečky
    const hits: THREE.Intersection[] = [];
    l.raycast(new THREE.Raycaster(), hits);
    expect(hits).toEqual([]);
  });
});
