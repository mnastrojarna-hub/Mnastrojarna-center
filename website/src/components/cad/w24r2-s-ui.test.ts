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

describe("QA3-U02: automatický název kola jde se změnou tabulky", () => {
  it("z13 → z12 přejmenuje automatický název, ruční název zůstane", async () => {
    const { autoRename, gearName } = await import("./gears/wizard-state");
    const d = { m: 2, z: 13 };
    const auto = gearName("spur", d);
    expect(auto).toMatch(/z13/);
    expect(autoRename("spur", d, { z: 12 }, auto)).toBe(gearName("spur", { m: 2, z: 12 }));
    expect(autoRename("spur", d, { z: 12 }, "Hnací kolo")).toBeNull();
    expect(autoRename("spur", d, { b: 30 }, auto)).toBeNull(); // název se nemění
  });
  it("hypoid: pastorek ↔ talířové kolo", async () => {
    const { autoRename, gearName } = await import("./gears/wizard-state");
    const d = { member: "wheel" };
    const n = autoRename("hypoid", d, { member: "pinion" }, gearName("hypoid", d));
    expect(n).toBe(gearName("hypoid", { member: "pinion" }));
    expect(n).not.toBe(gearName("hypoid", d));
  });
});

describe("QA3-U51: měření odliší střed hrany od celé hrany", () => {
  it("položka s uchopeným bodem nese „Střed hrany“, celá hrana „Hrana“", async () => {
    const { measureItemLabel } = await import("./selection");
    expect(measureItemLabel({ kind: "edge", index: 8, at: "mid", point: [90, 20, 20] })).toBe("◦ Střed hrany 9");
    expect(measureItemLabel({ kind: "edge", index: 8 })).toBe("Hrana 9");
    expect(measureItemLabel({ kind: "edge", index: 2, at: "center", point: [0, 0, 0] })).toMatch(/kružnice hrany 3/);
  });
});
