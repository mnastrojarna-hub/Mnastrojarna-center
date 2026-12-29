/** Vlna 26, B2 / B3: pořadí načítání dílů, rozpočet paměti zobrazení, uvolnění skrytých dílů. */
import { describe, expect, it } from "vitest";
import type { BuildResult, ComponentSource } from "../types";
import { isLoaded, loadPlan, meshBytes, notePartSizes, releaseHidden, viewBudget } from "./view-budget";

const src = (id: string): ComponentSource => ({ kind: "file", fileName: `${id}.step`, format: "step", data: `mnblob:${id}` });
const leaf = (id: string, hidden = false) => ({ key: id, hidden, comp: { source: src(id) } });
const res = (n: number) => ({ mesh: { vertices: new Float32Array(n), normals: new Float32Array(n), triangles: new Uint32Array(n), faceGroups: new Int32Array(0), lines: new Float32Array(0), edgeGroups: new Int32Array(0) }, metrics: { volume: n }, status: [] }) as unknown as BuildResult;

describe("paměť zobrazení velké sestavy", () => {
  it("viditelné díly první, od největšího; při nedostatku se skryté nenačítají", () => {
    notePartSizes([{ id: "maly", box: [[0, 0, 0], [1, 1, 1]] }, { id: "velky", box: [[0, 0, 0], [900, 1, 1]] }, { id: "stred", box: [[-5, 0, 0], [50, 1, 1]] }, { id: "skryty", box: [[0, 0, 0], [5000, 1, 1]] }]);
    const l = [leaf("maly"), leaf("skryty", true), leaf("stred"), leaf("velky"), leaf("velky"), leaf("hotovy")];
    expect([...loadPlan(l, (k) => k === "hotovy", false).keys()]).toEqual(["velky", "stred", "maly", "skryty"]);
    expect([...loadPlan(l, (k) => k === "hotovy", true).keys()]).toEqual(["velky", "stred", "maly"]);
    // malý soubor bez známých rozměrů: pořadí sestavy
    expect([...loadPlan([leaf("x"), leaf("y"), leaf("z")], () => false, false).keys()]).toEqual(["x", "y", "z"]);
  });
  it("skrytý díl pustí síť, míry zůstanou; díl viditelný jinde zůstane celý", () => {
    const cache = new Map([["a", res(300)], ["b", res(300)]]);
    const freed = releaseHidden([leaf("a", true), leaf("b", true), leaf("b")], cache);
    expect(freed).toBe(meshBytes(res(300)));
    expect(cache.get("a")!.mesh).toBeNull();
    expect(cache.get("a")!.metrics!.volume).toBe(300);
    expect(isLoaded(cache.get("a"))).toBe(false);
    expect(isLoaded(cache.get("b"))).toBe(true);
    expect(isLoaded(undefined)).toBe(false);
    expect(releaseHidden([leaf("a", true)], cache)).toBe(0);
    // díl bez sítě od začátku (chyba stavby) je načtený – nezkouší se pořád znovu
    expect(isLoaded({ mesh: null, status: [] } as unknown as BuildResult)).toBe(true);
  });
  it("rozpočet podle zařízení, uživatel ho může zvětšit", () => {
    expect(viewBudget(0, 8)).toBeGreaterThan(viewBudget(0, 4));
    expect(viewBudget(0, 0.5)).toBeLessThan(100 * 1048576);
    expect(viewBudget(1, 4)).toBeCloseTo(viewBudget(0, 4) * 1.5);
  });
});
