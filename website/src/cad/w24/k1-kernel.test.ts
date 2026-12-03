/**
 * Vlna 24, kolo 2, stopa k1 (jádro): booleovské operace (QA3-B11 / TV-034), odsazení sousedních ploch (QA3-B12),
 * setback (QA3-B13), náhrada plochy (QA3-B22 / B23), uzavření ploch (QA3-U17), kontrola ploch (QA3-U20),
 * zesílení vyduté plochy (QA3-B28), tenká stěna z jediné úsečky (QA3-B17). Vlastní neutrální geometrie.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import { exactCheck } from "../check";
import { offsetFaces, replacePlanarFace } from "../direct";
import { exportCheck } from "../agent-out";
import { writeStepFile } from "../formats/export";
import { newExtFeature } from "../defaults";
import { emptyDoc, type CadDoc, type Feature, type SketchEntity, type SketchPlane, type Vec2 } from "../types";
import "../ext/index";
import "../feat/index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

let n = 0;
const id = () => `k${++n}`;
const sketch = (plane: SketchPlane, entities: SketchEntity[]): Feature => ({ id: id(), name: "Skica", type: "sketch", plane, entities });
const line = (a: Vec2, b: Vec2): SketchEntity => ({ id: id(), type: "line", a, b });
const rect = (cx: number, cy: number, w: number, h: number): SketchEntity => ({ id: id(), type: "rect", cx, cy, w, h, r: 0, angle: 0 });
const XY: SketchPlane = { kind: "base", name: "XY", offset: 0 };
const XZ: SketchPlane = { kind: "base", name: "XZ", offset: 0 };
const YZ: SketchPlane = { kind: "base", name: "YZ", offset: 0 };
const doc = (features: Feature[]): CadDoc => ({ ...emptyDoc("Test"), features });
const ext = (features: Feature[], name: string, data: Record<string, unknown>): Feature => {
  const f = newExtFeature(doc(features), name);
  if (f.type === "ext") f.data = { ...f.data, ...data };
  return { ...f, id: id() };
};
const vol = (s: r.Shape3D) => r.measureVolume(s);
const faceBy = (s: r.Shape3D, pred: (c: number[], n: number[]) => boolean) =>
  s.faces.findIndex((f) => {
    const c = f.center;
    const nn = f.normalAt(c);
    return pred([c.x, c.y, c.z], [nn.x, nn.y, nn.z]);
  });

describe("QA3-B12: odsazení sousedních ploch ven", () => {
  it("dvě sousední boční plochy +2 mm: roh vyplněný (62 × 42 × 15, objem 39 060)", () => {
    const box = r.makeBox([0, 0, 0], [60, 40, 15]) as r.Shape3D;
    const fx = faceBy(box, (c, nn) => nn[0] < -0.9);
    const fy = faceBy(box, (c, nn) => nn[1] < -0.9);
    const out = offsetFaces(box, [fx, fy], 2);
    expect(vol(out)).toBeCloseTo(62 * 42 * 15, 6);
    expect(out.faces.length).toBe(6);
    expect(exactCheck(out).valid).toBe(true);
  });
  it("tři plochy společného vrcholu +2 mm: roh i hrany vyplněné; dovnitř beze změny chování", () => {
    const box = r.makeBox([0, 0, 0], [10, 10, 10]) as r.Shape3D;
    const ids = [0, 1, 2].map((k) => faceBy(box, (c, nn) => nn[k] > 0.9));
    expect(vol(offsetFaces(box, ids, 2))).toBeCloseTo(12 ** 3, 6);
    expect(vol(offsetFaces(r.makeBox([0, 0, 0], [10, 10, 10]) as r.Shape3D, ids, -2))).toBeCloseTo(8 ** 3, 6);
  });
});

describe("QA3-B23 / B22: Nahradit plochu (posun) – sousední plochy se dotáhnou", () => {
  // šikmý hranol: obdélník 40 × 30 vysunutý pod 30° (výška 17,32, posun v X 10)
  const H = 20 * Math.cos(Math.PI / 6);
  const prism = () => r.basicFaceExtrusion(r.makePolygon([[0, 0, 0], [40, 0, 0], [40, 30, 0], [0, 30, 0]]), new r.Vector([10, 0, H])) as unknown as r.Shape3D;
  it("spodní plocha −5: bez zbytkového klínu (objem = průřez × zkrácená výška, minZ 5)", () => {
    const p = prism();
    const out = replacePlanarFace(p, p.faces[faceBy(p, (c) => Math.abs(c[2]) < 1e-9)], -5)!;
    expect(vol(out)).toBeCloseTo(1200 * (H - 5), 4);
    expect(out.boundingBox.bounds[0][2]).toBeCloseTo(5, 6);
  });
  it("spodní plocha +5: šikmé stěny prodloužené (minX −5·tg30°)", () => {
    const p = prism();
    const out = replacePlanarFace(p, p.faces[faceBy(p, (c) => Math.abs(c[2]) < 1e-9)], 5)!;
    expect(vol(out)).toBeCloseTo(1200 * (H + 5), 4);
    expect(out.boundingBox.bounds[0][0]).toBeCloseTo(-5 * Math.tan(Math.PI / 6), 4);
  });
  it("model s tělesem a volnou plochou: posun plochy tělesa projde a volná plocha zůstane", async () => {
    const box: Feature = { id: id(), name: "Kvádr", type: "box", size: [60, 40, 20], position: [0, 0, 0], centered: false, mode: "new" };
    const sk = sketch({ kind: "base", name: "XY", offset: 50 }, [rect(0, 0, 20, 10)]);
    const pl = ext([box, sk], "surf.planar", { sketchId: sk.id });
    const first = await buildDoc(doc([box, sk, pl]));
    const bottom = faceBy(first.body as r.Shape3D, (c, nn) => Math.abs(c[2]) < 1e-9 && nn[2] < -0.9);
    const rp = ext([box, sk, pl], "surf.replaceFace", { faces: [bottom], distance: 5 });
    const res = await buildDoc(doc([box, sk, pl, rp]));
    expect(res.status.every((s) => s.ok), JSON.stringify(res.status.map((s) => s.error))).toBe(true);
    expect(res.metrics?.volume).toBeCloseTo(60 * 40 * 25, 3);
    expect(res.metrics?.free).toBe(1);
  }, 60_000);
});

describe("QA3-U17 / QA3-U20: plochy → těleso a kontrola samotných ploch", () => {
  const closed = () => {
    const sk = sketch(XY, [rect(20, 15, 40, 30)]);
    const top = sketch({ kind: "base", name: "XY", offset: 20 }, [rect(20, 15, 40, 30)]);
    const f: Feature[] = [sk, top];
    f.push(ext(f, "surf.extrude", { sketchId: sk.id, distance: 20 }));
    f.push(ext(f, "surf.planar", { sketchId: sk.id }));
    f.push(ext(f, "surf.planar", { sketchId: top.id }));
    f.push(ext(f, "surf.sew", { tolerance: 0.01 }));
    return f;
  };
  it("Uzavřít do tělesa: účinek = nové těleso s jeho objemem, ne „objem beze změny“", async () => {
    const f = closed();
    f.push(ext(f, "surf.close", { mode: "add", tolerance: 0.01 }));
    const res = await buildDoc(doc(f));
    const st = res.status[res.status.length - 1];
    expect(st.ok && !st.warning).toBe(true);
    expect(st.effect).toMatchObject({ op: "new", level: "changed" });
    expect(st.effect?.dV).toBeCloseTo(24000, 3);
  }, 60_000);
  it("Kontrola geometrie na modelu jen z ploch: bez chyby „nulový objem“, s informací o zkontrolovaných plochách", async () => {
    const f = closed();
    f.push(ext(f, "adv.check", { strict: true }));
    const res = await buildDoc(doc(f));
    const st = res.status[res.status.length - 1];
    expect(st.ok).toBe(true);
    expect(st.info).toMatch(/model nemá objemové těleso – zkontrolováno 6 ploch/);
  }, 60_000);
});

describe("QA3-B11 / TV-034: průnik a rozdíl dvou posunutých těles s kulovými plochami", () => {
  const body = () => (r.draw([0, 0]).lineTo([20, 0]).lineTo([1e-4, 50]).lineTo([0, 50]).close().sketchOnPlane("XZ").revolve([0, 0, 1]) as r.Shape3D).fuse(r.makeSphere(8).translate([0, 0, 50]) as r.Shape3D) as r.Shape3D;
  const pair = () => [body(), body().translate([10, 0, 0]) as r.Shape3D] as const;
  it("průnik, rozdíl oběma směry a sjednocení: objemy souhlasí (A∩B = A + B − A∪B), výsledky přesně platné", () => {
    const [a0, b0] = pair();
    const VA = vol(a0);
    const union = vol(a0.fuse(b0));
    const [a1, b1] = pair();
    const common = a1.intersect(b1);
    expect(vol(common)).toBeCloseTo(2 * VA - union, 3);
    expect(exactCheck(common).valid).toBe(true);
    const [a2, b2] = pair();
    const ba = b2.cut(a2);
    expect(vol(ba)).toBeCloseTo(union - VA, 3);
    expect(exactCheck(ba).valid).toBe(true);
    // vstupní tělesa zůstávají použitelná (dřív je sjednocení ploch poškodilo – další operace „null shape“)
    expect(vol(a2.cut(b2))).toBeCloseTo(union - VA, 3);
  });
});

describe("QA3-B13: setback 8 mm u lokálního vrcholu", () => {
  it("výsledek přesně platný (dřív 1 vadná plocha z 10)", async () => {
    const box: Feature = { id: id(), name: "Kvádr", type: "box", size: [60, 40, 20], position: [0, 0, 0], centered: false, mode: "new" };
    const fil = {
      id: id(), name: "Zaoblení", type: "fillet", radius: 3, edges: [9, 5, 4], kind: "setback", setback: 6,
      edgeSigs: { 4: { t: "LINE", c: [60, 0, 10], s: 20, n: 12 }, 5: { t: "LINE", c: [60, 20, 20], s: 40, n: 12 }, 9: { t: "LINE", c: [30, 0, 20], s: 60, n: 12 } },
      setbacks: [{ at: { kind: "vertex", index: 4, sig: { t: "V", c: [60, 0, 20], s: 0 } }, d: 8 }],
    } as unknown as Feature;
    const res = await buildDoc(doc([box, fil]));
    expect(res.status.every((s) => s.ok)).toBe(true);
    expect(res.metrics?.faces).toBe(10);
    expect(exactCheck(res.body as r.Shape3D).valid).toBe(true);
  }, 60_000);
});

describe("QA3-B28: Zesílit vydutou (vnitřní válcovou) plochu, Přidat", () => {
  it("přidá vrstvu R18..20 s kladným objemem a těleso zachová", async () => {
    const prof = sketch(XY, [line([-10, 0], [10, 0])]);
    const pathSk = sketch(YZ, [{ id: id(), type: "arc", a: [0, 0], b: [20, 20], c: [0, 40] } as SketchEntity]);
    const f: Feature[] = [prof, pathSk];
    f.push(ext(f, "surf.sweep", { profileId: prof.id, pathId: pathSk.id, frenet: false }));
    f.push(ext(f, "surf.thicken", { thickness: 2, side: "reverse", mode: "add" }));
    const half = await buildDoc(doc(f));
    const shell = Math.PI * (22 ** 2 - 20 ** 2) * 10; // půlmezikruží R20..22 × šířka 20
    expect(half.metrics?.volume).toBeCloseTo(shell, 2);
    const fs = (half.body as r.Shape3D).faces.map((x, i) => ({ i, t: x.geomType, a: r.measureArea(x) }));
    const inner = fs.filter((x) => x.t !== "PLANE").sort((p, q) => p.a - q.a)[0]?.i ?? -1;
    expect(fs[inner]?.a, JSON.stringify(fs)).toBeCloseTo(Math.PI * 20 * 20, 3);
    expect(inner).toBeGreaterThanOrEqual(0);
    f.push({ id: id(), name: "Zesílit", type: "thicken", faces: [inner], thickness: 2, mode: "add" } as Feature);
    const res = await buildDoc(doc(f));
    const st = res.status[res.status.length - 1];
    expect(st.ok && !st.warning, st.warning).toBe(true);
    expect(res.metrics?.volume).toBeCloseTo(shell + Math.PI * (20 ** 2 - 18 ** 2) * 10, 2);
  }, 60_000);
});

describe("QA3-B17: tenká stěna z jediné úsečky", () => {
  it("tažení úsečky 12 mm po dráze 60 mm, na střed 1 mm → hranol 12 × 1 × 60 (720 mm³)", async () => {
    const pathSk = sketch(XZ, [line([0, 0], [0, 60])]);
    const prof = sketch(XY, [line([-6, 0], [6, 0])]);
    const sw = { id: id(), name: "Tažení", type: "sweep", pathId: pathSk.id, profileId: prof.id, mode: "new", frenet: false, transition: "transformed", keepNormal: true, thin: { side: "mid", t1: 1 } } as unknown as Feature;
    const res = await buildDoc(doc([pathSk, prof, sw]));
    expect(res.status.every((s) => s.ok), JSON.stringify(res.status.map((s) => s.error))).toBe(true);
    expect(res.metrics?.volume).toBeCloseTo(720, 6);
  }, 60_000);
  it("vysunutí úsečky 10 mm o 20 mm, tenká stěna ven 2 mm → 400 mm³", async () => {
    const sk = sketch(YZ, [line([0, 0], [10, 0])]);
    const ex = { id: id(), name: "Vysunutí", type: "extrude", sketchId: sk.id, distance: 20, symmetric: false, reverse: false, mode: "new", thin: { side: "one", t1: 2 } } as Feature;
    const res = await buildDoc(doc([sk, ex]));
    expect(res.status.every((s) => s.ok), JSON.stringify(res.status.map((s) => s.error))).toBe(true);
    expect(res.metrics?.volume).toBeCloseTo(400, 6);
  }, 60_000);
});

describe("QA3-B126 / B127: plochy, které po STEP neprojdou přesnou kontrolou", () => {
  const circle = (r0: number): SketchEntity => ({ id: id(), type: "circle", cx: 0, cy: 0, r: r0 }) as SketchEntity;
  it("prodloužení válcové plochy přes kruhovou hranu = přesný válec (G1 i G2), STEP po načtení přesně platný", async () => {
    for (const continuity of ["G1", "G2"]) {
      const sk = sketch(XY, [circle(20)]);
      const f: Feature[] = [sk];
      f.push(ext(f, "surf.extrude", { sketchId: sk.id, distance: 20 }));
      const first = await buildDoc(doc(f));
      const edges = (first.body as r.Shape3D).edges;
      const top = edges.findIndex((e) => e.geomType === "CIRCLE" && Math.abs(e.startPoint.z - 20) < 1e-9);
      expect(top).toBeGreaterThanOrEqual(0);
      f.push(ext(f, "surf.extendEdge", { edges: [top], length: 10, continuity }));
      const res = await buildDoc(doc(f));
      expect(res.status.every((s) => s.ok), JSON.stringify(res.status.map((s) => s.error))).toBe(true);
      const body = res.body as r.Shape3D;
      expect(body.boundingBox.bounds[1][2]).toBeCloseTo(30, 6);
      expect(body.faces.every((x) => x.geomType === "CYLINDRE")).toBe(true);
      expect(r.measureArea(body)).toBeCloseTo(2 * Math.PI * 20 * 30, 3);
      const back = (await r.importSTEP(new Blob([writeStepFile(body) as BlobPart]))) as r.Shape3D;
      expect(exactCheck(back).valid).toBe(true);
    }
  }, 120_000);
  it("záplata prostorové smyčky, která by byla přesně neplatná, se odmítne s vysvětlením; model zůstane", async () => {
    const sk = sketch(XY, [{ id: id(), type: "polyline", points: [[0, 0], [10, 0], [10, 5]], closed: false } as SketchEntity]);
    const f: Feature[] = [sk];
    f.push(ext(f, "surf.extrude", { sketchId: sk.id, distance: 20 }));
    const first = await buildDoc(doc(f));
    const body = first.body as r.Shape3D;
    // celý obvod otevřeného L pláště (všechny hrany kromě společné svislé hrany v rohu)
    const loop = body.edges.map((e, i) => ({ e, i })).filter(({ e }) => !(Math.abs(e.startPoint.x - 10) < 1e-9 && Math.abs(e.startPoint.y) < 1e-9 && Math.abs(e.endPoint.x - 10) < 1e-9 && Math.abs(e.endPoint.y) < 1e-9)).map(({ i }) => i);
    f.push(ext(f, "surf.patch", { edges: loop }));
    const res = await buildDoc(doc(f));
    const st = res.status[res.status.length - 1];
    expect(st.ok, "záplata měla být odmítnuta").toBe(false);
    expect(st.error).toMatch(/Záplata z hran: .*přesnou kontrolou neplatná .*záplata odmítnuta, model zůstává v posledním platném stavu/);
    expect(res.metrics?.faces).toBeGreaterThanOrEqual(2);
  }, 60_000);
});

describe("Zásada rychle × přesně: export – soubor přesně platný, model ne", () => {
  it("řádek kontroly = ⚠ geom.exact-invalid s čísly ploch modelu, ne „věrná kopie“", () => {
    const box: [[number, number, number], [number, number, number]] = [[0, 0, 0], [10, 10, 10]];
    const c = exportCheck({ solids: 1, volume: 1000, bbox: box, valid: true, validExact: false, badFaces: 2, badFaceIds: [3, 7] }, { solids: 1, volume: 1000, bbox: box, valid: true, validExact: true, faces: 12 }, "STEP");
    expect(c.level).toBe("warn");
    expect(c.code).toBe("geom.exact-invalid");
    expect(c.line).toMatch(/^⚠ .*MODEL je přesnou kontrolou neplatný \(vadných ploch 2: F3, F7\)/);
    expect(c.line).not.toMatch(/→ věrná kopie/);
  });
});
