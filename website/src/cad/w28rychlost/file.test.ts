import { beforeEach, describe, expect, it } from "vitest";
import { sourceKey } from "../assembly";
import { projectJson, savedRevMismatch, stripModelRev } from "../engine/project-json";
import { flattenLeaves } from "../asm-flatten";
import type { AsmComponent, BuildResult, CadDoc } from "../types";
import { testKit } from "../w26vykres/testkit";
import { forgetShapes, noteShapes, packOnePart, packShapes, partShape, shapeOf } from "./file-shapes";

const base = { app: "mnastrojarna-cad", version: 2, material: "ocel" } as const;
const part = (name: string, d: number): CadDoc => ({ ...base, name, kind: "part", features: [{ id: `f${d}`, type: "cylinder", name: "Válec 1", radius: d / 2, height: 40, position: [0, 0, 0], axis: "Z", mode: "add", note: "x".repeat(200) }] }) as unknown as CadDoc;
let n = 0;
const comp = (doc: CadDoc, x: number): AsmComponent => ({ id: `c${++n}`, name: doc.name, source: { kind: doc.kind === "assembly" ? "asm" : "part", doc: structuredClone(doc) }, placement: { position: [x, 0, 0], rotation: [0, 0, 0] } }) as AsmComponent;
const asm = (name: string, components: AsmComponent[]): CadDoc => ({ ...base, name, kind: "assembly", features: [], components }) as CadDoc;

/** VE28-12: opakovaný díl je v souboru jednou, otevřený dokument je stejný jako před uložením */
describe("menší soubor sestavy", () => {
  it("stejné díly a podsestavy jen jednou, i vnořené", () => {
    const pin = part("Čep", 8);
    const sub = asm("Řada", Array.from({ length: 40 }, (_, i) => comp(pin, i * 10)));
    // dvě kopie téže podsestavy (stejná i s id komponent) a čep navíc nahoře
    const top = asm("Celek", [comp(sub, 0), comp(sub, 500), comp(pin, -50), comp(part("Deska", 90), 0)]);
    const { json, modelRev } = projectJson(top);
    expect(json.split('"Válec 1"').length - 1).toBe(2);
    const raw = JSON.parse(json) as CadDoc;
    expect(stripModelRev(raw)).toEqual(top);
    expect(savedRevMismatch(raw)).toBeNull();
    expect(projectJson(stripModelRev(raw)).modelRev).toBe(modelRev);
  });

  it("malý díl zůstává čitelný s odsazením, soubor bez opakování beze změny", () => {
    const one = asm("Jeden", [comp(part("Čep", 8), 0)]);
    const { json } = projectJson(one);
    expect(json).toContain('\n "name": "Jeden"');
    expect(JSON.parse(json)).not.toHaveProperty("sources");
  });

  it("poškozený odkaz na díl otevření odmítne", () => {
    const pin = part("Čep", 8);
    const raw = JSON.parse(projectJson(asm("S", [comp(pin, 0), comp(pin, 9)])).json) as CadDoc & { sources: object };
    raw.sources = {};
    expect(() => stripModelRev(raw)).toThrow(/sources 1/);
  });
});

/** VE28-08: hotový tvar v souboru */
describe("hotové tvary v souboru", () => {
  beforeEach(() => forgetShapes());

  it("tvar se vrátí stejný; změněný díl ho nedostane; jiná verze programu = jen dočasně", async () => {
    const kit = await testKit();
    const pin = part("Čep", 8);
    const doc = asm("S", [comp(pin, 0), comp(pin, 20)]);
    const key = sourceKey({ kind: "part", doc: pin });
    expect(flattenLeaves(doc).map((l) => l.key)).toEqual([key, key]);
    const built = (await kit.kernel.asmParts([{ key, source: { kind: "part", doc: pin } }], 0, 1, true))[0].result as BuildResult;
    const shapes = await packShapes([key, key, "neni"], (k) => (k === key ? built : null));
    expect(Object.keys(shapes!.parts)).toEqual([key]);
    const raw = JSON.parse(projectJson(doc, 1, [], shapes).json) as CadDoc;
    expect(stripModelRev(raw)).toEqual(doc);
    noteShapes(raw);
    const got = await shapeOf(key);
    expect(got?.current).toBe(true);
    expect(got?.result.metrics).toEqual(built.metrics);
    expect(got?.result.mesh!.triangles.length).toBe(built.mesh!.triangles.length);
    expect(await shapeOf(sourceKey({ kind: "part", doc: part("Čep", 9) }))).toBeNull();
    expect((await shapeOf(key, "0.0.1"))?.current).toBe(false);
  }, 120_000);

  it("samostatný díl nese tvar, jen když se staví dlouho; po otevření se ukáže hned", async () => {
    const kit = await testKit();
    const doc = part("Čep", 8);
    const built = await kit.kernel.build(doc);
    expect(await packOnePart(doc, { ...built, ms: 20 })).toBeUndefined();
    // přírůstková stavba: poslední krok byl rychlý, celý postup ne
    const shapes = await packOnePart(doc, { ...built, ms: 20, status: built.status.map((s) => ({ ...s, ms: 9000 })) });
    const raw = JSON.parse(projectJson(doc, 1, [], shapes).json) as CadDoc;
    expect(stripModelRev(raw)).toEqual(doc);
    expect(await partShape(doc)).toBeNull();
    noteShapes(raw);
    expect((await partShape({ ...doc, name: "Jiné jméno" }))?.metrics).toEqual(built.metrics);
    expect(await partShape(part("Čep", 9))).toBeNull();
  }, 120_000);

  it("díl s chybou se neuloží, poškozený tvar se nepoužije", async () => {
    expect(await packShapes(["a"], () => ({ status: [{ id: "f", ok: false }], mesh: { triangles: new Uint32Array(3) }, metrics: null }) as unknown as BuildResult)).toBeUndefined();
    noteShapes({ shapes: { app: "1", parts: { a: "AAAA", b: 5 } } });
    expect(await shapeOf("a")).toBeNull();
    expect(await shapeOf("b")).toBeNull();
  });
});
