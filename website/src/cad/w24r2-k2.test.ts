/** Vlna 24, kolo 2, stopa k2 – prvky dílu a plochy (regresní testy, neutrální geometrie). */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildShape } from "./build";
import fs from "node:fs";
const LOG = process.env.K2LOG;
const log = (...a: unknown[]) => { if (LOG) fs.appendFileSync(LOG, JSON.stringify(a) + "\n"); };
import { emptyDoc, type CadDoc, type Feature } from "./types";
import "./ext/index";
import "./feat/index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 60_000);

const doc = (features: Feature[]): CadDoc => ({ ...emptyDoc(), features });
const F = (x: object) => x as unknown as Feature;
const sketch = (id: string, plane: string, entities: object[]) => F({ id, name: id, type: "sketch", plane: { kind: "base", name: plane, offset: 0 }, entities });
const line = (id: string, a: number[], b: number[]) => ({ id, type: "line", a, b });
const st = (res: Awaited<ReturnType<typeof buildShape>>, id: string) => res.status.find((s) => s.id === id);
const vol = (res: Awaited<ReturnType<typeof buildShape>>) => (res.body ? r.measureVolume(res.body as never) : 0);

describe("QA3-B17 – otevřený profil (jedna úsečka) s tenkou stěnou", () => {
  it("vysunutí jediné úsečky Na střed 2 mm dá těleso", async () => {
    const res = await buildShape(doc([sketch("s", "XY", [line("l", [-6, 0], [6, 0])]), F({ id: "x", name: "V", type: "extrude", sketchId: "s", distance: 20, symmetric: false, reverse: false, mode: "new", thin: { side: "mid", t1: 2 } })]));
    expect(st(res, "x")?.ok).toBe(true);
    expect(vol(res)).toBeCloseTo(12 * 2 * 20, 3); // obě strany o 1 mm, rovné konce (sloučeno s k1: pás jako hranol)
  }, 60_000);
  it("tažení jediné úsečky po dráze s tenkou stěnou", async () => {
    const res = await buildShape(doc([sketch("p", "XY", [line("l", [-6, 0], [6, 0])]), sketch("d", "XZ", [line("m", [0, 0], [0, 60])]), F({ id: "w", name: "T", type: "sweep", profileId: "p", pathId: "d", mode: "new", frenet: false, transition: "transformed", thin: { side: "mid", t1: 1 } })]));
    expect(st(res, "w")?.ok).toBe(true);
    expect(vol(res)).toBeCloseTo(12 * 1 * 60, 3);
  }, 60_000);
});

describe("QA3-B118 – vysunutí ve směru „Tečna křivky“ kruhové hrany (duplicita QA3-B03)", () => {
  it("XY profil podél tečny horní kružnice válce se odmítne (tečna leží v rovině skici), XZ profil projde", async () => {
    const cyl = F({ id: "c", name: "Válec", type: "cylinder", radius: 20, height: 40, position: [0, 0, 0], axis: "z", mode: "new" });
    const base = await buildShape(doc([cyl]));
    const idx = base.body!.edges.findIndex((e) => Math.abs(e.pointAt(0).z - 40) < 1e-6 && Math.abs(e.pointAt(0.5).z - 40) < 1e-6);
    expect(idx).toBeGreaterThanOrEqual(0);
    const rect = (id: string, plane: string, cx: number, cy: number) => sketch(id, plane, [{ id: id + "r", type: "rect", cx, cy, w: 5, h: 5, r: 0, angle: 0 }]);
    const cut = (sk: string) => F({ id: "x", name: "V", type: "extrude", sketchId: sk, distance: 20, symmetric: false, reverse: false, mode: "cut", dir: { kind: "tangent", ref: { kind: "edge", index: idx } } });
    const xy = await buildShape(doc([cyl, rect("s", "XY", 7.5, 2.5), cut("s")]));
    expect(st(xy, "x")?.ok).toBe(false);
    expect(st(xy, "x")?.error).toMatch(/rovině skici/);
    const xz = await buildShape(doc([cyl, rect("s", "XZ", 7.5, 20), cut("s")]));
    expect(st(xz, "x")?.ok).toBe(true);
    expect(vol(xz)).toBeLessThan(vol(base) - 100);
  }, 60_000);
});

describe("QA3-B10 / QA3-B19 – odkaz vybraný v živém náhledu se převede na těleso před prvkem", () => {
  it("vrchol kužele vybraný v náhledu koule: po převodu přežije změnu výšky kužele", async () => {
    const { rebaseRef } = await import("./ref-resolve");
    const { vertexPositions } = await import("./inspect");
    const cone = (h: number) => F({ id: "k", name: "Kužel", type: "cone", radius1: 20, radius2: 0, height: h, position: [0, 0, 0], axis: "y", mode: "new" });
    const ball = (ref: object) => F({ id: "b", name: "Koule", type: "sphere", radius: 8, position: [0, 0, 0], mode: "add", positionRef: ref });
    const before = (await buildShape(doc([cone(30)]))).body!;
    const preview = (await buildShape(doc([cone(30), F({ id: "b", name: "Koule", type: "sphere", radius: 8, position: [0, 0, 0], mode: "add" })]))).body!;
    const pv = vertexPositions(preview);
    let pi = -1;
    for (let i = 0; i * 3 + 2 < pv.length; i++) if (Math.hypot(pv[i * 3], pv[i * 3 + 1], pv[i * 3 + 2] - 30) < 1e-3) pi = i; // špička (osa Y = výška ve Z jádra)
    expect(pi).toBeGreaterThanOrEqual(0);
    const res = rebaseRef(preview, before, { kind: "vertex", index: pi });
    expect("ref" in res).toBe(true);
    const ref = (res as { ref: { index: number } }).ref;
    const bv = vertexPositions(before);
    expect(bv[ref.index * 3 + 2]).toBeCloseTo(30, 6);
    // výška 30 → 40: převedený odkaz dál ukazuje na špičku (koule se posune), index z náhledu by na kuželi neexistoval
    const ok = await buildShape(doc([cone(40), ball(ref)]));
    expect(st(ok, "b")?.ok).toBe(true);
    expect(ok.body!.boundingBox.bounds[1][2]).toBeCloseTo(48, 3);
    // původní chyba: index z náhledu na kuželi výšky 40 neodpovídá – stavba selže
    expect(st(await buildShape(doc([cone(40), ball({ kind: "vertex", index: pi, sig: { t: "V", c: [0, 0, 30], s: 0 } })])), "b")?.ok).toBe(false);
  }, 60_000);

  it("klik na horní plochu náhledu s kapsou vybere horní plochu původního kvádru (ne jinou plochu se stejným indexem)", async () => {
    const { rebaseRef } = await import("./ref-resolve");
    const box = F({ id: "q", name: "Kvádr", type: "box", size: [80, 50, 5], position: [0, 0, 0], centered: false, mode: "new" });
    const before = (await buildShape(doc([box]))).body!;
    const pocket = F({ id: "c", name: "Kapsa", type: "box", size: [40, 10, 2], position: [20, 20, 3], centered: false, mode: "cut" });
    const preview = (await buildShape(doc([box, pocket]))).body!;
    const click: [number, number, number] = [5, 5, 5];
    const pi = preview.faces.findIndex((f) => f.geomType === "PLANE" && Math.abs(f.center.z - 5) < 1e-6);
    expect(pi).toBeGreaterThanOrEqual(0);
    const res = rebaseRef(preview, before, { kind: "face", index: pi }, click);
    const ref = (res as { ref: { index: number } }).ref;
    const top = before.faces[ref.index];
    expect(top.center.z).toBeCloseTo(5, 6);
    expect(top.center.x).toBeCloseTo(40, 6);
    // dno kapsy existuje jen v náhledu → odmítnout s vysvětlením
    const bottom = preview.faces.findIndex((f) => Math.abs(f.center.z - 3) < 1e-6);
    const bad = rebaseRef(preview, before, { kind: "face", index: bottom }, [30, 25, 3]);
    expect("error" in bad && bad.error).toMatch(/vznikla až upravovaným prvkem/);
  }, 60_000);
});

describe("QA3-B20 / QA3-B21 – kopule a kruhový lem jsou přesné, ne mnohoúhelník / kuželové pásy", () => {
  const cyl = F({ id: "c", name: "Válec", type: "cylinder", radius: 20, height: 40, position: [0, 0, 0], axis: "z", mode: "new" });
  const topOf = async () => (await buildShape(doc([cyl]))).body!.faces.findIndex((f) => f.geomType === "PLANE" && f.center.z > 39);
  const ext = (id: string, e: string, data: object) => F({ id, name: id, type: "ext", ext: e, data });
  it("kopule R 10, výška 4 přidá přesně objem polovičního elipsoidu (2/3·π·R²·h), plocha není kuželová", async () => {
    const top = await topOf();
    const base = vol(await buildShape(doc([cyl])));
    const res = await buildShape(doc([cyl, ext("d", "adv.dome", { faces: [top], height: 4, radius: 10, mode: "add" })]));
    expect(st(res, "d")?.ok).toBe(true);
    expect(vol(res) - base).toBeCloseTo((2 / 3) * Math.PI * 100 * 4, 2);
    expect(res.body!.faces.some((f) => (f.geomType as string) === "CONE")).toBe(false);
    const cut = await buildShape(doc([cyl, ext("d", "adv.dome", { faces: [top], height: 2, radius: 2, mode: "cut" })]));
    expect(base - vol(cut)).toBeCloseTo((2 / 3) * Math.PI * 4 * 2, 3);
  }, 60_000);
  it("lem 3 × 2 na čele válce R 20 je přesné mezikruží (objem π(20² − 17²)·2), drážka taky", async () => {
    const top = await topOf();
    const base = vol(await buildShape(doc([cyl])));
    const lip = await buildShape(doc([cyl, ext("l", "adv.lipGroove", { faces: [top], kind: "lip", width: 3, depth: 2, inset: 0 })]));
    expect(st(lip, "l")?.ok).toBe(true);
    expect(vol(lip) - base).toBeCloseTo(Math.PI * (400 - 289) * 2, 3);
    const gr = await buildShape(doc([cyl, ext("g", "adv.lipGroove", { faces: [top], kind: "groove", width: 3, depth: 2, inset: 2 })]));
    expect(base - vol(gr)).toBeCloseTo(Math.PI * (18 * 18 - 15 * 15) * 2, 3);
  }, 60_000);
});

describe("QA3-B125 / QA3-B25 – prodloužení válcové plochy, válec za volnou šroubovicí", () => {
  const ext = (id: string, e: string, data: object) => F({ id, name: id, type: "ext", ext: e, data });
  it("prodloužit válcový plášť R 20 × 20 o 10 mm: bez interní chyby, plášť výšky 40 (obvod se nepřekrývá)", async () => {
    const sk = sketch("s", "XY", [{ id: "c", type: "circle", cx: 0, cy: 0, r: 20 }]);
    const res = await buildShape(doc([sk, ext("e", "surf.extrude", { sketchId: "s", distance: 20 }), ext("x", "surf.extend", { faces: [0], length: 10 })]));
    expect(st(res, "x")?.ok).toBe(true);
    expect(r.measureArea(res.body as never)).toBeCloseTo(2 * Math.PI * 20 * 40, 3);
  }, 60_000);
  it("válec Přidat po volné šroubovici vytvoří těleso, šroubovice zůstane", async () => {
    const res = await buildShape(doc([ext("h", "surf.helix", { radius: 15, pitch: 8, turns: 1.5, position: [0, 0, 0], axis: { kind: "axis", axis: "Y" }, lefthand: true }), F({ id: "c", name: "V", type: "cylinder", radius: 15, height: 12, position: [0, 0, 0], axis: "y", mode: "add" })]));
    expect(st(res, "c")?.ok).toBe(true);
    expect(vol(res)).toBeCloseTo(Math.PI * 225 * 12, 3);
    expect(res.body!.edges.some((e) => (e.geomType as string) !== "LINE" && (e.geomType as string) !== "CIRCLE")).toBe(true);
    const cut = await buildShape(doc([ext("h", "surf.helix", { radius: 15, pitch: 8, turns: 1.5, position: [0, 0, 0], axis: { kind: "axis", axis: "Y" }, lefthand: true }), F({ id: "c", name: "V", type: "cylinder", radius: 15, height: 12, position: [0, 0, 0], axis: "y", mode: "cut" })]));
    expect(st(cut, "c")?.ok).toBe(false);
  }, 60_000);
});

describe("QA3-B27 / QA3-U21 – tažení po šroubovici: profil přes osu, převzetí existující šroubovice", () => {
  const ext = (id: string, e: string, data: object) => F({ id, name: id, type: "ext", ext: e, data });
  const rect = (cx: number) => sketch("s", "XZ", [{ id: "r", type: "rect", cx, cy: 0, w: 8, h: 4, r: 0, angle: 0 }]);
  const hs = (extra: object) => ext("w", "surf.helixSweep", { profile: "sketch", sketchId: "s", radius: 15, pitch: 8, turns: 1.5, position: [0, 0, 0], axis: { kind: "axis", axis: "Y" }, lefthand: true, mode: "add", ...extra });
  it("profil se středem na ose se odmítne s vysvětlením, profil posunutý na X 15 projde", async () => {
    const bad = await buildShape(doc([rect(0), hs({})]));
    expect(st(bad, "w")?.ok).toBe(false);
    expect(st(bad, "w")?.error).toMatch(/protíná osu šroubovice/);
    const ok = await buildShape(doc([rect(15), hs({})]));
    expect(st(ok, "w")?.ok).toBe(true);
    expect(vol(ok)).toBeGreaterThan(100);
  }, 60_000);
  it("Převzít šroubovici: kruhový drát po existující šroubovici – stejný výsledek jako stejná čísla, změna šroubovice se projeví", async () => {
    const helix = (pitch: number) => ext("h", "surf.helix", { radius: 10, pitch, turns: 3, position: [0, 0, 0], axis: { kind: "axis", axis: "Z" }, lefthand: false });
    const wire = (extra: object) => ext("w", "surf.helixSweep", { profile: "circle", wire: 2, radius: 99, pitch: 99, turns: 1, position: [0, 0, 0], axis: { kind: "axis", axis: "Z" }, lefthand: false, mode: "add", ...extra });
    const a = await buildShape(doc([helix(5), wire({ helixId: "h" })]));
    const b = await buildShape(doc([wire({ radius: 10, pitch: 5, turns: 3 })]));
    expect(st(a, "w")?.ok).toBe(true);
    expect(vol(a)).toBeCloseTo(vol(b), 3);
    const c = await buildShape(doc([helix(6), wire({ helixId: "h" })]));
    expect(c.body!.boundingBox.bounds[1][2]).toBeGreaterThan(a.body!.boundingBox.bounds[1][2] + 2);
    const miss = await buildShape(doc([wire({ helixId: "zzz" })]));
    expect(st(miss, "w")?.error).toMatch(/Převzatá šroubovice/);
  }, 60_000);
});

describe("QA3-B24 – výplň G2 rovinného kruhového otvoru", () => {
  const ext = (id: string, e: string, data: object) => F({ id, name: id, type: "ext", ext: e, data });
  it("G2 na rovinné ploše s kruhovým otvorem vytvoří výplň (rovina = G2), bez chybné hlášky o smyčce", async () => {
    const sk = sketch("s", "XY", [{ id: "r", type: "rect", cx: 0, cy: 0, w: 60, h: 60, r: 0, angle: 0 }, { id: "c", type: "circle", cx: 0, cy: 0, r: 10 }]);
    const base = await buildShape(doc([sk, ext("p", "surf.planar", { sketchId: "s" })]));
    // otvor = obě půlkruhové hrany kružnice (MOD-surf.patch, kolo 3b: jen jedna hrana je neuzavřená smyčka – přesně neplatná výplň se odmítne)
    const circ = base.body!.edges.flatMap((e, i) => ((e.geomType as string) === "CIRCLE" ? [i] : []));
    expect(circ).toHaveLength(2);
    for (const c of ["G1", "G2"]) {
      const res = await buildShape(doc([sk, ext("p", "surf.planar", { sketchId: "s" }), ext("f", "surf.fill", { edges: circ, continuity: c, sew: false })]));
      expect(st(res, "f")?.ok).toBe(true);
      expect(st(res, "f")?.warning).toBeUndefined();
      expect(res.body!.faces.length).toBe(2);
    }
  }, 60_000);
});

describe("QA3-B16 / QA3-U153 – tažení s jedinou skicou, tenká stěna dovnitř větší než profil", () => {
  it("nové tažení při jediné skice: dráha = skica, profil kruh bez skici – postaví se", async () => {
    const { newFeature } = await import("./defaults");
    const path = sketch("d", "XZ", [line("m", [0, 0], [0, 60])]);
    const sw = newFeature(doc([path]), "sweep") as unknown as { pathId: string; circleRadius?: number };
    expect(sw.pathId).toBe("d");
    expect(sw.circleRadius).toBe(5);
    const res = await buildShape(doc([path, sw as unknown as Feature]));
    expect(vol(res)).toBeCloseTo(Math.PI * 25 * 60, 2);
  }, 60_000);
  it("čtverec 10 × 10, Dovnitř 6 mm → odmítnuto s vysvětlením (ne tiše plný hranol); Dovnitř 2 mm → dutá stěna", async () => {
    const sq = sketch("s", "XY", [{ id: "r", type: "rect", cx: 0, cy: 0, w: 10, h: 10, r: 0, angle: 0 }]);
    const ex = (t: number) => F({ id: "x", name: "V", type: "extrude", sketchId: "s", distance: 10, symmetric: false, reverse: false, mode: "new", thin: { side: "in", t1: t } });
    const bad = await buildShape(doc([sq, ex(6)]));
    expect(st(bad, "x")?.ok).toBe(false);
    expect(st(bad, "x")?.error).toMatch(/dutina by zanikla/);
    const ok = await buildShape(doc([sq, ex(2)]));
    expect(vol(ok)).toBeCloseTo((100 - 36) * 10, 3);
  }, 60_000);
});


describe("QA3-U158 – šablonování s rozdílným počtem otvorů upozorní u výsledku", () => {
  it("tři kruhové profily, otvor jen ve dvou → plné těleso s varováním, které jmenuje profily", async () => {
    const prof = (id: string, z: number, hole?: number) => F({ id, name: id, type: "sketch", plane: { kind: "base", name: "XY", offset: z }, entities: [{ id: id + "c", type: "circle", cx: 0, cy: 0, r: 20 }, ...(hole ? [{ id: id + "h", type: "circle", cx: 0, cy: 0, r: hole }] : [])] });
    const res = await buildShape(doc([prof("A", 0, 4), prof("B", 20, 6), prof("C", 40), F({ id: "l", name: "L", type: "loft", sketchIds: ["A", "B", "C"], ruled: false, mode: "new" })]));
    expect(st(res, "l")?.ok).toBe(true);
    expect(st(res, "l")?.warning).toMatch(/Otvory vynechány.*A: 1, B: 1, C: 0/);
  }, 60_000);
});

describe("QA3-U14 – náhled volby „Všechny dosavadní prvky“", () => {
  it("šablonování jako základ se vynechá a formulář to řekne; další prvek se zahrne", async () => {
    const { mirrorAllPreview } = await import("./ext/advanced");
    const fs2 = [F({ id: "s", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [] }), F({ id: "l", name: "Šablonování 1", type: "loft", sketchIds: [], ruled: false, mode: "new" }), F({ id: "c", name: "Válec 1", type: "cylinder", radius: 2, height: 2, position: [0, 0, 0], axis: "z", mode: "add" }), F({ id: "m", name: "Zrcadlit prvky 1", type: "ext", ext: "adv.mirrorFeatures", data: { all: true } })];
    expect(mirrorAllPreview({ features: fs2 }, "m")).toEqual({ included: ["Válec 1"], skipped: ["Šablonování 1"] });
  });
});

describe("QA3-U04 – bod na hraně v % délky: mez s vysvětlením", () => {
  it("125 % se odmítne s hláškou, 0–100 % projde; poměr mezi body 0–1", async () => {
    const { POINT_OPTIONS, optionRangeError } = await import("./refs");
    const pct = POINT_OPTIONS.find((o) => o.id === "percent")!.needsValue!;
    expect(optionRangeError(125, pct.min, pct.max)).toMatch(/nejvýše 100/);
    expect(optionRangeError(-5, pct.min, pct.max)).toMatch(/alespoň 0/);
    expect(optionRangeError(100, pct.min, pct.max)).toBeNull();
    const bt = POINT_OPTIONS.find((o) => o.id === "between")!.needsValue!;
    expect(optionRangeError(1.5, bt.min, bt.max)).toMatch(/nejvýše 1/);
  });
});

describe("QA3-U15 – Znovu použít nástroj: posun od bodu k bodu", () => {
  it("kopie válce posunutá od jeho středu dole k rohu kvádru odebere na správném místě", async () => {
    const box = F({ id: "q", name: "Kvádr", type: "box", size: [40, 40, 10], position: [0, 0, 0], centered: false, mode: "new" });
    const cyl = F({ id: "c", name: "Čep", type: "cylinder", radius: 3, height: 10, position: [20, 20, 0], axis: "z", mode: "cut" });
    const reuse = (data: object) => F({ id: "u", name: "U", type: "ext", ext: "adv.combineTool", data: { feature: "c", mode: "cut", offset: [0, 0, 0], ...data } });
    const res = await buildShape(doc([box, cyl, reuse({ fromRef: { kind: "xyz", p: [20, 20, 0] }, toRef: { kind: "xyz", p: [10, 10, 0] } })]));
    expect(st(res, "u")?.ok).toBe(true);
    expect(vol(res)).toBeCloseTo(16000 - 2 * Math.PI * 9 * 10, 2);
    const half = await buildShape(doc([box, cyl, reuse({ fromRef: { kind: "xyz", p: [0, 0, 0] } })]));
    expect(st(half, "u")?.error).toMatch(/oba body/);
  }, 60_000);
});

describe("QA3-U16 / U18 / U22 / U23 / U24 – nápovědy formulářů vysvětlují význam a alternativu", () => {
  it("hinty parametrů nesou vysvětlení", async () => {
    const { getExt } = await import("./ext/registry");
    const hint = (ext: string, key?: string) => {
      const d = getExt(ext)!;
      return key ? String(((d.params ?? []).find((p) => p.key === key) as { hint?: string } | undefined)?.hint ?? "") : String(d.hint ?? "");
    };
    expect(hint("adv.textOnCyl", "depth")).toMatch(/dno znaku je rovinné/);
    expect(hint("surf.extend", "length")).toMatch(/Prodloužit přes hranu/);
    expect(hint("surf.helixSweep", "radius")).toMatch(/u profilu Skica se nepoužije/);
    expect(hint("surf.thicken")).toMatch(/Tvorba › Zesílit/);
    expect(hint("surf.project", "sketchId")).toMatch(/kolmo k rovině skici/);
  });
});
