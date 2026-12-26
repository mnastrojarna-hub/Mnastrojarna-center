/** Vlna 27 (VM27-08): změna modelu se na listu označí, kóta najde své místo v modelu a prvek své kóty – nad skutečným jádrem. */
import { beforeAll, expect, it } from "vitest";
import type { MeshData } from "../types";
import { testKit } from "../w26vykres/testkit";
import { addChanges } from "./changes";
import { edgesOfFaces, edgesOfPlace, meshEdges, modelCoords } from "./in-model";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);
const DIL = ['nový díl "Držák"', "kvádr 80 40 50", "díra 12 skrz v 20 20", "materiál 1.0570", "výkres nový", "kótovat", "výkres stav"];

it("změna rozměru, přidaná díra a smazaný prvek jsou na listu označené, dokud je člověk nevezme na vědomí", async () => {
  const r = await run([...DIL, 'upravit "Kvádr 1" size=100;40;50', "díra 8 skrz v 60 20", "výkres přepočítat", "výkres změny", "výkres stav"]);
  expect(r.errors.map((e) => e.text)).toEqual([]);
  const c = r.ws.present().drawings![0].changes!;
  expect(c.find((x) => x.kind === "value")).toMatchObject({ was: expect.stringMatching(/80/), now: expect.stringMatching(/100/) });
  expect(c.some((x) => x.kind === "new" && /8/.test(x.now!))).toBe(true);
  expect(r.txt).toMatch(/80 → 100|80.*→.*100/);
  const g = await run([...DIL, 'smazat "Díra 1"', "výkres přepočítat", "výkres změny"]);
  expect(g.ws.present().drawings![0].changes!.some((x) => x.kind === "gone" && /12/.test(x.was!))).toBe(true);
  const h = await run([...DIL, 'upravit "Kvádr 1" size=100;40;50', "výkres přepočítat", "výkres změny hotovo", "výkres změny"]);
  expect(h.ws.present().drawings![0].changes).toBeUndefined();
}, 240000);

it("změna modelu nechá kótě druh, desetinná místa, předponu i toleranci", async () => {
  const r = await run([...DIL, 'výkres upravit 80 místa=2 předpona="cca "', "výkres upravit 40 druh=kontrolní", "výkres tolerance 80 -0,1 -0,3", 'upravit "Kvádr 1" size=100;40;50', "výkres přepočítat", "výkres stav"]);
  expect(r.errors.map((e) => e.text)).toEqual([]);
  const ann = r.ws.present().drawings![0].annotations;
  expect(ann.find((a) => a.type === "dim" && a.tolerance)).toMatchObject({ places: 2, prefix: "cca ", tolerance: { upper: -0.1, lower: -0.3 } });
  expect(ann.some((a) => a.role === "check")).toBe(true);
}, 180000);

it("výkres ukázat a najít: kóta řekne místo a řídicí rozměr, prvek své kóty", async () => {
  const r = await run([...DIL, "výkres ukázat 50", 'výkres najít "Kvádr 1"', "výkres ukázat a99", 'výkres najít "Nic"']);
  expect(r.errors).toHaveLength(2);
  expect(r.txt).toMatch(/místo v modelu .*řídí .*Kvádr 1/);
  expect(r.txt).toMatch(/Kvádr 1 na listu: .*80/);
}, 180000);

it("kóta najde hrany modelu, plocha své hrany", () => {
  // krychle 10 × 10 × 10: 4 svislé hrany a horní / dolní obrys
  const P: [number, number, number][] = [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [0, 0, 10], [10, 0, 10], [10, 10, 10], [0, 10, 10]];
  const E = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  const m = {
    vertices: new Float32Array(P.flat()),
    normals: new Float32Array(24),
    triangles: new Uint32Array([4, 5, 6, 4, 6, 7]),
    faceGroups: new Int32Array([0, 6, 1]),
    lines: new Float32Array(E.flatMap(([a, b]) => [...P[a], ...P[b]])),
    edgeGroups: new Int32Array(E.flatMap((_, i) => [2 * i, 2, i])),
  } as MeshData;
  expect(meshEdges(m)).toHaveLength(12);
  // pohled zepředu: x vpravo, z nahoru; šířka dole = přední dolní hrana (0), svislá vlevo = přední levá (8)
  const cam = { d: [0, -1, 0] as [number, number, number], x: [1, 0, 0] as [number, number, number] };
  expect(edgesOfPlace(m, { view: "front", cam, pts: [[0, 0], [10, 0]] })).toEqual([0]);
  expect(edgesOfPlace(m, { view: "front", cam, pts: [[0, 0], [0, -10]] })).toEqual([8]);
  expect(modelCoords({ view: "front", cam, pts: [[0, -10]] })).toBe("X 0 Z 10");
  expect(edgesOfFaces(m, [1]).sort((a, b) => a - b)).toEqual([4, 5, 6, 7]);
});

it("sčítání změn: návrat na původní hodnotu změnu zruší, přidaná a zase smazaná kóta také", () => {
  const a = addChanges(undefined, [{ id: "x", kind: "value", was: "80", now: "100" }, { id: "n", kind: "new", now: "Ø8" }]);
  expect(addChanges(a, [{ id: "x", kind: "value", was: "100", now: "120" }])![0]).toMatchObject({ was: "80", now: "120" });
  expect(addChanges(a, [{ id: "x", kind: "value", was: "100", now: "80" }, { id: "n", kind: "gone", was: "Ø8" }])).toBeUndefined();
});
