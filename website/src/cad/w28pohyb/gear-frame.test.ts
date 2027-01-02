/** Ozubení se měří od uložení kol: otočená převodovka není rozpor, převod na unášeči se řídí otáčením vůči unášeči. */
import { describe, expect, it } from "vitest";
import { solveMates, type FaceGeo, type GeoProvider } from "../mates";
import { runMotion } from "../motion";
import { emptyDoc, type AsmComponent, type CadDoc, type Mate, type MotionStudy, type Placement, type Vec3 } from "../types";

const cyl = (origin: Vec3, normal: Vec3 = [0, 0, 1]): FaceGeo => ({ kind: "cylinder", origin, normal, radius: 10 });
const at = (position: Vec3, rotation: Vec3 = [0, 0, 0]): Placement => ({ position, rotation });
const comp = (id: string, placement: Placement, fixed = false): AsmComponent => ({ id, name: id, source: { kind: "part", doc: emptyDoc(id) }, placement, ...(fixed ? { fixed: true } : {}) });
const I = 4.4;
/** rám s osami A (0, 0) a B (162, 0); kolo A a B na nich */
const G: Record<string, FaceGeo[]> = { base: [cyl([0, 0, 0])], frame: [cyl([0, 0, 0]), cyl([162, 0, 0])], A: [cyl([0, 0, 0])], B: [cyl([0, 0, 0])] };
const geo: GeoProvider = (r) => G[r.compId]?.[r.face] ?? null;
const m = (id: string, type: Mate["type"], a: string, fa: number, b: string, fb: number, more: Partial<Mate> = {}): Mate => ({ id, type, a: { compId: a, face: fa }, b: { compId: b, face: fb }, ...more });
const gear = m("gear", "gear", "A", 0, "B", 0, { value: I });
const doc = (components: AsmComponent[], mates: Mate[]): CadDoc => ({ ...emptyDoc("P"), kind: "assembly", components, mates });
const rotZ = (v: Vec3, deg: number): Vec3 => {
  const a = (deg * Math.PI) / 180;
  return [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
};

describe("ozubení měřené od spojnice os", () => {
  const bearings = [m("ha", "hinge", "A", 0, "frame", 0), m("hb", "hinge", "B", 0, "frame", 1)];
  it("převodovka otočená jako celek o 90° (kola drží rám) není konflikt a nic se nepohne", () => {
    const d0 = doc([comp("frame", at([0, 0, 0]), true), comp("A", at([0, 0, 0])), comp("B", at([162, 0, 0]))], [...bearings, gear]);
    const r0 = solveMates(d0, geo);
    expect(r0.status.gear).toBe("ok");
    const turned = doc([comp("frame", at([0, 0, 0], [0, 0, 90]), true), comp("A", at([0, 0, 0], [0, 0, 90]), true), comp("B", at(rotZ([162, 0, 0], 90), [0, 0, 90]), true)], r0.mates!);
    const r1 = solveMates(turned, geo);
    expect(r1.status.gear).toBe("ok");
    expect(r1.moved).toEqual([]);
    // naklopení celé převodovky (osy z Z do X)
    const tip = doc([comp("frame", at([0, 0, 0], [0, 90, 0]), true), comp("A", at([0, 0, 0], [0, 90, 0]), true), comp("B", at([0, 0, -162], [0, 90, 0]), true)], r0.mates!);
    expect(solveMates(tip, geo).status.gear).toBe("ok");
  });
  it("kolo B drženo jinak, než žádá převod, zůstane konflikt", () => {
    const r0 = solveMates(doc([comp("frame", at([0, 0, 0]), true), comp("A", at([0, 0, 0])), comp("B", at([162, 0, 0]))], [...bearings, gear]), geo);
    const d = doc([comp("frame", at([0, 0, 0]), true), comp("A", at([0, 0, 0], [0, 0, 90]), true), comp("B", at([162, 0, 0], [0, 0, 90]), true)], r0.mates!);
    expect(solveMates(d, geo).status.gear).toBe("conflict");
  });
  it("nový převod na rozházených kolech: zachytí se až v poloze na osách, kola se zbytečně nepootočí", () => {
    const r = solveMates(doc([comp("frame", at([0, 0, 0]), true), comp("A", at([10, 40, 60])), comp("B", at([200, -90, 60]))], [gear, ...bearings]), geo);
    expect(Object.values(r.status)).toEqual(["ok", "ok", "ok"]);
    for (const c of r.components) expect(c.placement.rotation.map((v) => Math.abs(v) < 1e-6)).toEqual([true, true, true]);
  });
  it("planeta na unášeči: pevné kolo A (převod 4,4 = zB/zA), otočení unášeče o 90° natočí B o 90·(1 + 1/4,4)", async () => {
    const d = doc(
      [comp("base", at([0, 0, 0]), true), comp("A", at([0, 0, 0]), true), comp("frame", at([0, 0, 0])), comp("B", at([162, 0, 0]))],
      [m("carrier", "hinge", "frame", 0, "base", 0), m("hb", "hinge", "B", 0, "frame", 1), gear],
    );
    const r = await runMotion(d, geo, { steps: 30, duration: 1, motors: [{ id: "q", kind: "rotary", mate: "carrier", from: 0, to: 90 }] } as unknown as MotionStudy);
    const p = r.steps.at(-1)!.place;
    expect(r.conflictSteps).toBe(0);
    expect(Math.abs(p.frame.rotation[2])).toBeCloseTo(90, 4);
    const turned = ((p.B.rotation[2] % 360) + 360) % 360;
    const want = 90 * (1 + 1 / I);
    expect(Math.min(Math.abs(turned - want), Math.abs(turned - (360 - want)))).toBeLessThan(1e-3);
  });
  it("kolo bez uložení převod jen natočí, nikam ho neposune; jakmile ho uložení drží, měří se od spojnice os", () => {
    const r0 = solveMates(doc([comp("A", at([0, 0, 0]), true), comp("B", at([162, 0, 0]))], [gear]), geo);
    const r1 = solveMates(doc([comp("A", at([0, 0, 0], [0, 0, 44]), true), comp("B", at([162, 0, 0]))], r0.mates!), geo);
    const b = r1.components.find((c) => c.id === "B")!.placement;
    expect(b.position).toEqual([162, 0, 0]);
    expect(Math.abs(b.rotation[2])).toBeCloseTo(44 / I, 4);
    const frame = comp("frame", at([0, 0, 0]), true);
    const r2 = solveMates(doc([frame, comp("A", at([0, 0, 0])), comp("B", at([162, 0, 0]))], [...bearings, ...r0.mates!]), geo);
    const all = doc([comp("frame", at([0, 0, 0], [0, 0, 90]), true), comp("A", at([0, 0, 0], [0, 0, 90]), true), comp("B", at(rotZ([162, 0, 0], 90), [0, 0, 90]), true)], r2.mates!);
    expect(solveMates(all, geo).status.gear).toBe("ok");
  });
});

describe("sestava uložená starší verzí (natočení kol od pevného směru)", () => {
  const V = 162;
  const bearings = [m("ha", "hinge", "A", 0, "frame", 0), m("hb", "hinge", "B", 0, "frame", 1)];
  /** starý tvar: dvě čísla, bez údaje, od čeho se měří */
  const old = { ...gear, phase: [0, 0] } as Mate;
  const turned = (b: Vec3, frame: Vec3 = [0, 0, 90]) => doc([comp("frame", at([0, 0, 0], frame), true), comp("A", at([0, 0, 0], [0, 0, 90]), true), comp("B", at(rotZ([V, 0, 0], frame[2]), b), true)], [...bearings, old]);
  it("rozpor jen z natočení celku se převede sám a znovuotevřený soubor sedí", () => {
    const r = solveMates(turned([0, 0, 90]), geo);
    expect(r.status.gear).toBe("ok");
    expect(r.moved).toEqual([]);
    expect(r.mates!.find((x) => x.id === "gear")!.phase).toHaveLength(3);
    const again = solveMates({ ...turned([0, 0, 90]), mates: r.mates }, geo);
    expect(again.status.gear).toBe("ok");
    expect(again.mates).toBeUndefined(); // převádí se jednou
  });
  it("skutečný rozpor zůstane: kolo B o 5° vedle, nebo kola otočená bez rámu", () => {
    for (const d of [turned([0, 0, 95]), turned([0, 0, 90.01]), turned([0, 0, 90], [0, 0, 0]), turned([0, 0, 90], [0, 0, 80])]) {
      const r = solveMates(d, geo);
      expect(r.status.gear).toBe("conflict");
      expect(r.mates?.find((x) => x.id === "gear")?.phase ?? [0, 0]).toHaveLength(2);
    }
  });
  it("uložený soubor starého tvaru: otevře se bez rozporu i s objemy, vazba 3 ze 3", async () => {
    const { readFileSync } = await import("node:fs");
    const { testKit } = await import("../w26vykres/testkit");
    const run = await testKit();
    const file = JSON.parse(readFileSync(new URL("../../../testdata/prevod-stary-tvar.mcad", import.meta.url), "utf8")) as CadDoc;
    expect(file.mates!.find((x) => x.type === "gear")!.phase).toHaveLength(2);
    const faces = new Map<string, FaceGeo>();
    const { sourceKey } = await import("../assembly");
    for (const c of file.components!) await run.kernel.asmParts([{ key: sourceKey(c.source), source: c.source }]);
    for (const x of file.mates!)
      for (const r of [x.a, x.b]) {
        const c = file.components!.find((y) => y.id === r.compId)!;
        const f = (await run.kernel.mateFace(sourceKey(c.source), r.face))!;
        faces.set(`${r.compId}:${r.face}`, f as unknown as FaceGeo);
      }
    const s = solveMates(file, (r) => faces.get(`${r.compId}:${r.face}`) ?? null);
    expect(Object.values(s.status)).toEqual(["ok", "ok", "ok"]);
  }, 60_000);
});
