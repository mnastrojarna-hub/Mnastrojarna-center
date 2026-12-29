import { beforeEach, describe, expect, it } from "vitest";
import { sourceKey } from "../assembly";
import { asmWorldBox } from "../engine/asm-box";
import { fileShapes } from "../engine/file-ready";
import type { AsmComponent, BuildResult, CadDoc, ComponentSource } from "../types";
import { testKit } from "../w26vykres/testkit";
import { forgetShapes, noteShapes, packShapes } from "./file-shapes";

const base = { app: "mnastrojarna-cad", version: 2, material: "ocel" } as const;
const part = (name: string, d: number, h: number): CadDoc => ({ ...base, name, kind: "part", features: [{ id: `f${d}`, type: "cylinder", name: "Válec 1", radius: d / 2, height: h, at: [0, 0, 0], op: "new" }] }) as unknown as CadDoc;
let n = 0;
const comp = (doc: CadDoc, position: [number, number, number], rotation: [number, number, number] = [0, 0, 0]): AsmComponent => ({ id: `c${++n}`, name: doc.name, source: { kind: "part", doc }, placement: { position, rotation } }) as unknown as AsmComponent;

/** VE28-08: textový režim a CLI – otevřená sestava se nestaví znovu, výsledky jsou stejné */
describe("sestava ze souboru bez nové stavby", () => {
  beforeEach(() => forgetShapes());
  // jména dílů jsou jiná v každém testu, aby jádro nemělo těleso z předchozího
  const make = (tag: string) => {
    const [a, b, c] = [part(`Deska ${tag}`, 90.5, 12), part(`Čep ${tag}`, 8.25, 41), part(`Kolík ${tag}`, 5.5, 23)];
    const doc = { ...base, name: "S", kind: "assembly", features: [], components: [comp(a, [0, 0, 0]), comp(b, [70, 3, 0], [17, 31, 5]), comp(b, [0, 0, 5]), comp(c, [60, 0, 0], [90, 0, 0])] } as unknown as CadDoc;
    return { doc, need: [a, b, c].map((d) => ({ key: sourceKey({ kind: "part", doc: d }), source: { kind: "part", doc: d } as ComponentSource })) };
  };

  it("díly se jen převezmou, obálka i kolize vyjdou jako po stavbě", async () => {
    const { kernel } = await testKit();
    // předloha: stejná sestava jinak pojmenovaná, postavená celá
    const ref = make("předloha");
    const refCache = new Map<string, BuildResult>((await kernel.asmParts(ref.need)).map((r) => [r.key, r.result]));
    const refBox = await asmWorldBox(kernel, ref.doc, refCache);
    const refHits = await kernel.interference(ref.doc);

    const t = make("soubor");
    // tvar dílu nezávisí na jménu – do „souboru“ jdou výsledky předlohy pod klíči této sestavy
    noteShapes({ shapes: await packShapes(t.need.map((p) => p.key), (k) => refCache.get(ref.need[t.need.findIndex((p) => p.key === k)].key)) });
    const built: string[] = [];
    const spy = { asmKnow: kernel.asmKnow, asmParts: (p: { key: string }[]) => built.push(...p.map((x) => x.key)) };
    const cache = new Map<string, BuildResult>();
    expect(await fileShapes(t.need, spy, cache)).toEqual(new Set(t.need.map((p) => p.key)));
    expect(built).toEqual([]);
    expect(t.need.map((p) => cache.get(p.key)!.metrics!.volume)).toEqual(ref.need.map((p) => refCache.get(p.key)!.metrics!.volume));
    expect([...(kernel.lightParts?.() ?? [])].filter((k) => cache.has(k))).toEqual([]); // měří se přesně, ne ze sítě
    expect(await asmWorldBox(kernel, t.doc, cache)).toEqual(refBox);
    const hits = await kernel.interference(t.doc);
    expect(hits.map((h) => +h.volume.toFixed(6))).toEqual(refHits.map((h) => +h.volume.toFixed(6)));
    expect(hits.length).toBeGreaterThan(0);
  }, 120_000);

  it("jiná verze tvarů, jediný díl nebo žádný soubor = staví se jako dřív", async () => {
    const { kernel } = await testKit();
    const t = make("stará");
    expect((await fileShapes(t.need, kernel, new Map())).size).toBe(0);
    const res = new Map((await kernel.asmParts(t.need)).map((r) => [r.key, r.result]));
    const keys = t.need.map((p) => p.key);
    noteShapes({ shapes: await packShapes(keys, (k) => res.get(k), "0.0.1") });
    expect((await fileShapes(t.need, kernel, new Map())).size).toBe(0);
    noteShapes({ shapes: await packShapes(keys, (k) => ({ ...res.get(k)! })) });
    expect((await fileShapes(t.need.slice(0, 1), kernel, new Map())).size).toBe(0);
    expect((await fileShapes(t.need, kernel, new Map())).size).toBe(3);
  }, 120_000);
});
