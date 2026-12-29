import { beforeEach, describe, expect, it } from "vitest";
import { sourceKey } from "../assembly";
import { projectJson, stripModelRev } from "../engine/project-json";
import { fileShapes } from "../engine/file-ready";
import type { AsmComponent, BuildResult, CadDoc, ComponentSource } from "../types";
import { testKit } from "../w26vykres/testkit";
import { forgetShapes, noteShapes, packShapes } from "./file-shapes";
import { readyOf, type KnownPart } from "./ready-body";

const base = { app: "mnastrojarna-cad", version: 2, material: "ocel" } as const;
/** deska s mnoha různými zářezy – staví se déle než mez pro uložení tělesa */
const plate = (name: string, n: number): CadDoc =>
  ({
    ...base,
    name,
    kind: "part",
    features: [
      { id: "p", type: "box", name: "Kvádr 1", size: [300, 200, 20], position: [0, 0, 0], centered: false, mode: "new" },
      ...Array.from({ length: n }, (_, i) => ({ id: `d${i}`, type: "cylinder", name: `Válec ${i}`, radius: 2 + (i % 7) * 0.31, height: 30, position: [10 + (i % 12) * 24, 12 + Math.floor(i / 12) * 24, -5], axis: "Z", mode: "cut" })),
    ],
  }) as unknown as CadDoc;
const pin = (name: string): CadDoc => ({ ...base, name, kind: "part", features: [{ id: "v", type: "cylinder", name: "Válec 1", radius: 6, height: 60, position: [100, 100, -20], axis: "Z", mode: "new" }] }) as unknown as CadDoc;
let n = 0;
const comp = (doc: CadDoc): AsmComponent => ({ id: `c${++n}`, name: doc.name, source: { kind: "part", doc }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } }) as unknown as AsmComponent;
const asm = (a: CadDoc, b: CadDoc): CadDoc => ({ ...base, name: "S", kind: "assembly", features: [], components: [comp(a), comp(b)] }) as unknown as CadDoc;
const src = (doc: CadDoc): { key: string; source: ComponentSource } => ({ key: sourceKey({ kind: "part", doc }), source: { kind: "part", doc } });

/** VE28-09: kolize, měření a export po otevření souboru díl nestaví z postupu */
describe("přesné těleso dílu v souboru", () => {
  beforeEach(() => forgetShapes());

  it("dlouho stavěný díl nese těleso, rychlý ne; soubor ho uloží a vrátí, dokument se nezmění", async () => {
    const { kernel } = await testKit();
    const [a, b] = [src(plate("Deska uložená", 70)), src(pin("Čep uložený"))];
    const res = new Map((await kernel.asmParts([a, b])).map((r) => [r.key, r.result]));
    expect(res.get(a.key)!.exact?.length).toBeGreaterThan(500);
    expect(res.get(b.key)!.exact).toBeUndefined();
    const shapes = await packShapes([a.key, b.key], (k) => res.get(k));
    expect(Object.keys(shapes!.bodies!)).toEqual([a.key]);
    const doc = asm((a.source as { doc: CadDoc }).doc, (b.source as { doc: CadDoc }).doc);
    const raw = JSON.parse(projectJson(doc, 1, [], shapes).json) as CadDoc;
    expect(stripModelRev(raw)).toEqual(doc);
    noteShapes(raw);
    const know: KnownPart[] = [];
    const cache = new Map<string, BuildResult>();
    await fileShapes([a, b], { asmKnow: async (p: KnownPart[]) => (know.push(...p), true) } as never, cache);
    expect(know.map((k) => !!k.ready)).toEqual([true, false]);
    expect(cache.get(a.key)!.exact).toEqual(res.get(a.key)!.exact);
  }, 120_000);

  it("jádro použije uložené těleso; poškozené nebo nesouhlasící zahodí a díl postaví", async () => {
    const { kernel } = await testKit();
    const built = (await kernel.asmParts([src(plate("Deska vzor", 70))]))[0].result;
    const ready = readyOf(built)!;
    const hit = async (tag: string, r: KnownPart["ready"], holes: number) => {
      const [p, c] = [plate(tag, holes), pin(`Čep ${tag}`)];
      await kernel.asmKnow([{ ...src(p), ready: r }]);
      const vol = (await kernel.asmParts([src(p)]))[0].result.metrics!.volume;
      return { vol, hits: (await kernel.interference(asm(p, c))).map((h) => +h.volume.toFixed(4)) };
    };
    const right = await hit("Deska z postupu", undefined, 70);
    expect(right.vol).toBeCloseTo(built.metrics!.volume, 6);
    expect(right.hits.length).toBe(1);
    // postup má jen 3 otvory: objem se 70 dokazuje, že se vzalo uložené těleso (jiný počet otvorů = jiný díl, jméno nerozhoduje)
    const own = await hit("Deska z tělesa", ready, 3);
    expect(own.vol).toBeCloseTo(built.metrics!.volume, 6);
    expect(own.hits).toEqual(right.hits);
    const full = built.metrics!.volume + 1000;
    expect((await hit("Deska poškozená", { ...ready, exact: ready.exact.slice(0, 200) }, 4)).vol).toBeGreaterThan(full);
    expect((await hit("Deska jiné plochy", { ...ready, faces: ready.faces + 1 }, 5)).vol).toBeGreaterThan(full);
  }, 120_000);
});
