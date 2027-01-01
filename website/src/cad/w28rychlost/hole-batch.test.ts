import { beforeAll, describe, expect, it, vi } from "vitest";
import * as r from "replicad";
import { buildDoc, buildShape, cachedSteps, clearBuildCache } from "../build";
import * as fastbool from "../fastbool";
import { faceOwner } from "../face-owner";
import { emptyDoc, type CadDoc, type Feature, type FeatureStatus } from "../types";
import { testKit } from "../w26vykres/testkit";
import { holeBatch } from "./hole-batch";

type Hole = Extract<Feature, { type: "hole" }>;
beforeAll(async () => void (await testKit()), 60_000);

const base = (more: Partial<Feature> = {}) => ({ id: "b", name: "Kvádr", type: "box", size: [240, 160, 25], position: [0, 0, 0], centered: false, mode: "new", ...more }) as unknown as Feature;
let n = 0;
const hole = (x: number, y: number, d: number, more: Partial<Hole> = {}) =>
  ({ id: `h${++n}`, name: `Díra ${n}`, type: "hole", position: [x, y, 25], axis: "Z", flip: false, diameter: d, depth: 0, cbDiameter: 0, cbDepth: 0, ...more }) as unknown as Feature & Hole;
const part = (...features: Feature[]): CadDoc => ({ ...emptyDoc("Deska"), features });
const tapped = { kind: "tapped", thread: "M6" } as const;
const bored = { cbDiameter: 11, cbDepth: 6.5, kind: "counterbore" } as const;
const sunk = { kind: "countersink", csDiameter: 12, csAngle: 90 } as const;

/** 40 různých děr v mřížce, mezi nimi všechno, co do společného řezu nepatří */
function mixed(): Feature[] {
  n = 0;
  const list: Feature[] = [];
  const spec: Partial<Hole>[] = [{}, tapped, bored, sunk, { depth: 12 }, { depth: 10, tipAngle: 180 }, { ...tapped, depth: 15 }, { flip: true, position: undefined }];
  for (let i = 0; i < 40; i++) {
    const [x, y] = [15 + (i % 8) * 29, 15 + Math.floor(i / 8) * 32];
    const { position: _, ...s } = spec[(i * 5) % 8];
    list.push(hole(x, y, 5 + (i % 3), "flip" in s ? { ...s, position: [x, y, 0] } : s));
    if (i === 12) list.push(hole(500, 500, 6)); // mimo těleso
    if (i === 15) list.push(hole(15 + 6 * 29 + 4, 47, 8)); // překryv s dírou 14
    if (i === 20) list.push(hole(0, 63, 6)); // přes okraj
    if (i === 24) list.push(hole(30, 95, 6, { position: [30, 95, 18] })); // začíná uvnitř tělesa
    if (i === 28) list.push(hole(30, 127, 6, { depth: 25, tipAngle: 180 })); // dno přesně ve spodní ploše
    if (i === 30) list.push(hole(60, 63, 6, { suppressed: true } as never));
    if (i === 33) list.push(hole(88, 127, 6, { kind: "tapped", thread: "M999" })); // chyba zadání
    if (i === 35) list.push(hole(30, 31, 4, { points: [{ kind: "xyz", p: [30, 31, 25] }, { kind: "xyz", p: [60, 31, 25] }] as never }));
  }
  return list;
}

const prints = (list: { boundingBox: r.BoundingBox; geomType: string }[]) => list.map((x) => `${x.geomType} ${x.boundingBox.bounds.flat().map((v) => (Math.round(v * 1e4) / 1e4 || 0).toFixed(4)).join(" ")}`);
type Snap = { status: FeatureStatus[]; faces: string[]; edges: string[]; volume: number; stepText: string };
async function snap(doc: CadDoc, on: boolean, keep = false): Promise<Snap> {
  if (!keep) clearBuildCache();
  holeBatch.on = on;
  try {
    const b = (await buildShape(doc)) as { body: r.Shape3D; status: FeatureStatus[] };
    const stepText = (await b.body.blobSTEP().text()).replace(/FILE_NAME[\s\S]*?;/, "").replace(/translator 8\.0 \d+/g, "translator");
    return { status: b.status, faces: prints(b.body.faces), edges: prints(b.body.edges), volume: r.measureVolume(b.body), stepText };
  } finally {
    holeBatch.on = true;
  }
}
/** stav bez času a s čísly zaokrouhlenými na šum měření objemu */
const bare = (s: FeatureStatus) => {
  const { ms: _, ...x } = s;
  const e = x.effect && { ...x.effect, dV: +x.effect.dV.toFixed(2), ...(x.effect.tool ? { tool: +x.effect.tool.toFixed(2) } : {}) };
  return e ? { ...x, effect: e } : x;
};
function same(a: Snap, b: Snap) {
  expect(b.status.map(bare)).toEqual(a.status.map(bare));
  expect(b.faces).toEqual(a.faces);
  expect(b.edges).toEqual(a.edges);
  expect(b.volume).toBeCloseTo(a.volume, 3);
}

describe("VE28-13: řada děr jedním řezem", () => {
  it("40 různých děr i s okrajovými případy: stavy, objem, plochy, hrany i STEP jako po jedné", async () => {
    const doc = part(base(), ...mixed());
    const one = await snap(doc, false);
    const spy = vi.spyOn(fastbool, "cutAll");
    const all = await snap(doc, true);
    const batched = spy.mock.calls.reduce((k, [, t]) => k + t.length, 0);
    spy.mockRestore();
    expect(batched).toBeGreaterThanOrEqual(24);
    same(one, all);
    expect(all.stepText).toBe(one.stepText);
    const text = all.status.map((s) => `${s.ok ? "" : "✗ "}${s.warning ?? s.error ?? ""}`);
    expect(text.filter((t) => /těleso nezměnil/.test(t))).toHaveLength(1);
    expect(text.filter((t) => /leží uvnitř materiálu/.test(t))).toHaveLength(1);
    expect(text.filter((t) => /Neznámý závit/.test(t))).toHaveLength(1);
  }, 120_000);

  it("deska se zahloubením, velkými i malými otvory a závity: pořadí ploch i STEP jako po jedné", async () => {
    n = 0;
    const at = (x: number, y: number, d: number, more: Partial<Hole> = {}) => hole(x, y, d, { ...more, position: [x, y, 30] });
    const list = [
      ...[30, 90].flatMap((y) => [15, 55, 85, 115, 145, 185].map((x) => at(x, y, 11, { kind: "counterbore", cbDiameter: 17.5, cbDepth: 10.5 }))),
      ...[45, 75].flatMap((y) => [40, 70, 100, 130, 160].map((x) => at(x, y, 20.4))),
      at(25, 60, 8.02),
      at(175, 60, 8.02),
      ...[10, 110].flatMap((y) => [40, 160].map((x) => at(x, y, 6.8, { kind: "tapped", thread: "M8", depth: 15 }))),
    ];
    const doc = part(base({ size: [200, 120, 30] } as never), ...list);
    const one = await snap(doc, false);
    const all = await snap(doc, true);
    same(one, all);
    expect(all.stepText).toBe(one.stepText);
  }, 120_000);

  it("odebrané válce v řadě: stejný výsledek jako po jednom, i přes okraj, do kapsy, se dnem a na povrchu", async () => {
    n = 0;
    const round = (x: number, y: number, z: number, height: number, radius = 4, more = {}) => ({ id: `v${++n}`, name: `Válec ${n}`, type: "cylinder", radius, height, position: [x, y, z], axis: "Z", mode: "cut", ...more }) as unknown as Feature;
    const list = [
      { ...base({ id: "kapsa", name: "Kapsa", size: [60, 40, 10], position: [90, 60, 15], mode: "cut" } as never) },
      ...Array.from({ length: 24 }, (_, i) => round(12 + (i % 8) * 29, 12 + Math.floor(i / 8) * 60, i % 3 ? -5 : 10, i % 3 ? 40 : 30, 3 + (i % 3))),
      round(120, 80, -5, 40), // dnem kapsy
      round(0, 45, -5, 40), // přes okraj
      round(20, 45, 0, 40), // začíná přesně ve spodní ploše
      round(60, 45, 8, 9), // dutina uvnitř
      round(60, 45, -5, 40, 4), // skrz dutinu
      round(200, 45, 5, 3, 4, { axis: "X" }),
      round(500, 45, 5, 3), // mimo
    ];
    const doc = part(base(), ...list);
    const one = await snap(doc, false);
    const spy = vi.spyOn(fastbool, "cutAll");
    const all = await snap(doc, true);
    const batched = spy.mock.calls.reduce((k, [, t]) => k + t.length, 0);
    spy.mockRestore();
    expect(batched).toBeGreaterThanOrEqual(20);
    same(one, all);
    expect(all.stepText).toBe(one.stepText);
  }, 120_000);

  it("řez se opravdu dělá společně a změna díry uprostřed nestaví vše od začátku", async () => {
    n = 0;
    const holes = Array.from({ length: 150 }, (_, i) => hole(8 + (i % 15) * 16, 8 + Math.floor(i / 15) * 15.5, 4 + (i % 3)));
    const doc = part(base(), ...holes);
    clearBuildCache();
    await buildShape(doc);
    expect(cachedSteps(doc).map((s) => s.n)).toEqual([1, 65, 129, 151]);
    const edit = (d: number) => part(base(), ...holes.map((h, i) => (i === 100 ? { ...h, diameter: d } : h)));
    await buildShape(edit(7));
    // stav těsně před měněnou dírou: další úprava téže díry na něj naváže
    expect(cachedSteps(edit(7)).map((s) => s.n)).toContain(101);
    const again = await snap(edit(8), true, true);
    same(await snap(edit(8), false), again);
  }, 180_000);

  it("jiné osy, kapsa, zaoblený okraj, stupňovitý díl: totéž jako po jedné", async () => {
    n = 0;
    const row = (k: number, f: (i: number) => Feature) => Array.from({ length: k }, (_, i) => f(i));
    const doc = part(
      base(),
      { id: "p", name: "Kapsa", type: "box", size: [80, 60, 20], position: [20, 55, 15], centered: false, mode: "cut" } as unknown as Feature,
      { id: "v", name: "Náboj", type: "cylinder", radius: 30, height: 15, position: [180, 80, 25], axis: "Z", mode: "add" } as unknown as Feature,
      { id: "o", name: "Otvor", type: "cylinder", radius: 12, height: 60, position: [180, 80, -5], axis: "Z", mode: "cut" } as unknown as Feature,
      { id: "z", name: "Zaoblení", type: "fillet", radius: 4, edges: "all" } as unknown as Feature,
      ...row(10, (i) => hole(180 + 21 * Math.cos((i * Math.PI) / 5), 80 + 21 * Math.sin((i * Math.PI) / 5), 4, { position: [180 + 21 * Math.cos((i * Math.PI) / 5), 80 + 21 * Math.sin((i * Math.PI) / 5), 40], ...(i % 2 ? sunk : {}), csDiameter: 6 })),
      ...row(12, (i) => hole(30 + (i % 4) * 18, 65 + Math.floor(i / 4) * 14, 5, { position: [30 + (i % 4) * 18, 65 + Math.floor(i / 4) * 14, 15], ...(i % 3 ? { depth: 8 } : {}) })),
      ...row(14, (i) => hole(0, 0, 5, { axis: "X", flip: true, position: [0, 12 + i * 10, 7], depth: 12 })),
      ...row(14, (i) => hole(0, 0, 5, { axis: "Y", position: [12 + i * 15, 160, 7], depth: 9 }))
    );
    const one = await snap(doc, false);
    const spy = vi.spyOn(fastbool, "cutAll");
    const all = await snap(doc, true);
    const batched = spy.mock.calls.reduce((k, [, t]) => k + t.length, 0);
    spy.mockRestore();
    expect(batched).toBeGreaterThanOrEqual(30);
    expect(one.status.every((s) => s.ok)).toBe(true);
    same(one, all);
    expect(all.stepText).toBe(one.stepText);
  }, 180_000);

  it("když společný řez nesedí, postaví se díry po jedné", async () => {
    n = 0;
    const doc = part(base(), ...Array.from({ length: 12 }, (_, i) => hole(15 + i * 17, 40, 6)));
    const one = await snap(doc, false);
    const real = fastbool.cutAll;
    // jádro „zapomene“ jednu díru
    const spy = vi.spyOn(fastbool, "cutAll").mockImplementation((b, t, o) => real(b, t.slice(1), o));
    try {
      same(one, await snap(doc, true));
      expect(spy).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
    }
  }, 60_000);

  it("výběr Prvek najde díru i uvnitř společného řezu", async () => {
    n = 0;
    const doc = part(base(), ...Array.from({ length: 20 }, (_, i) => hole(12 + (i % 10) * 24, 40 + Math.floor(i / 10) * 60, 6, i % 2 ? bored : {})));
    clearBuildCache();
    const { body } = (await buildDoc(doc)) as { body: r.Shape3D };
    const faces = body.faces;
    for (const k of [0, 7, 12, 19]) {
      const h = doc.features[k + 1] as Hole;
      const at = faces.findIndex((f) => f.geomType === "CYLINDRE" && Math.hypot(f.boundingBox.center[0] - h.position[0], f.boundingBox.center[1] - h.position[1]) < 0.1);
      const own = faceOwner(body, at, undefined, cachedSteps(doc), doc.features)!;
      expect([own.index, own.exact, own.faces.length]).toEqual([k + 1, true, k % 2 ? 3 : 1]);
    }
    const top = faces.findIndex((f) => f.geomType === "PLANE" && f.boundingBox.center[2] > 24.9);
    expect(faceOwner(body, top, undefined, cachedSteps(doc), doc.features)!.index).toBe(0);
  }, 60_000);
});
