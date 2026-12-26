/**
 * Vlna 24, kolo 8 (xb) – RES7-XV-PL022-OBLOUK: `prodloužit plochu E… 10 G2|G1` přes 90° oblouk R10 rovinné volné plochy.
 *
 * Dřív: pás = B-spline proložený 33 body, hrana pásu jen aproximací kružnice → po sešití s rovinou „hrana mimo plochu
 * v toleranci“: prvek ✓ „těleso platné“, ale `kontrola přesně` NEPLATNÉ (pás 235,619 mm²) a export ⚠ geom.exact-invalid.
 * Teď (surf-plane-strip.ts): pokračování roviny (G1 i G2) = táž rovina – pás na téže rovině ohraničený touž hranou,
 * soustřednou kružnicí R ± délka (úsečkou, proložením v rovině) a úsečkami na koncích → přesně platný, týž verdikt prvku
 * i kontroly. Pro ostatní plochy jeden verdikt (ext/surface-extend-check.ts): pás neprošlý přesnou kontrolou se zpřesní,
 * jinak ⚠ – nikdy ✓, když přesná kontrola hlásí vadu. Vlastní neutrální geometrie (obdélníky se zaoblením, kružnice).
 */
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import { setLang } from "../i18n";
import { buildDoc } from "../build";
import { exactCheck } from "../check";
import { newExtFeature } from "../defaults";
import { takeFeatureNotes } from "../feature-notes";
import { writeStepFile } from "../formats/export";
import { exactExtendParts } from "../ext/surface-extend-check";
import { sew } from "../ext/surface";
import { faceOf, interpCurve, curveData, surfaceFromRows, V3 } from "../surf-geom";
import { extensionStrip } from "../surf-a";
import { memoryFileSource, type EngineHost, type MemoryFiles } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { realHost } from "../w22/real-host";
import { emptyDoc, type CadDoc, type Feature, type SketchEntity, type SketchPlane } from "../types";
import type { Vec3 } from "../types";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

let n = 0;
const id = () => `x${++n}`;
const XY: SketchPlane = { kind: "base", name: "XY", offset: 0 };
const sketch = (entities: SketchEntity[]): Feature => ({ id: id(), name: `Skica ${n}`, type: "sketch", plane: XY, entities });
const base = (features: Feature[]): CadDoc => ({ ...emptyDoc("Plocha s obloukem"), features });
const ext = (features: Feature[], kind: string, data: Record<string, unknown>): Feature => {
  const f = newExtFeature(base(features), kind);
  if (f.type === "ext") f.data = { ...f.data, ...data };
  return f;
};
const build = async (features: Feature[]) => {
  const res = await buildDoc(base(features));
  return { res, body: res.body!, last: res.status[res.status.length - 1] };
};
const edgeNear = (body: r.AnyShape, p: Vec3) => {
  let best = -1;
  let bd = Infinity;
  body.edges.forEach((e, i) => {
    const m = e.pointAt(0.5);
    const d = Math.hypot(m.x - p[0], m.y - p[1], m.z - p[2]);
    if (d < bd) [bd, best] = [d, i];
  });
  return best;
};
const area = (s: r.AnyShape) => s.faces.reduce((a, f) => a + r.measureArea(f), 0);
const reload = async (s: r.AnyShape) => {
  const back = await r.importSTEP(new Blob([writeStepFile(s) as BlobPart]));
  return { x: exactCheck(back), area: area(back) };
};
const D45 = Math.SQRT1_2;
const Q = (R: number, R2: number) => (Math.PI / 4) * Math.abs(R2 * R2 - R * R);

/** obdélník 60 × 40 se zaoblenými rohy R10 (rovinná volná plocha) – oblouk v rohu (60, 40) */
const rounded = () => {
  const sk = sketch([{ id: id(), type: "rect", cx: 30, cy: 20, w: 60, h: 40, r: 10, angle: 0 }]);
  return [sk, ext([sk], "surf.planar", { sketchId: sk.id })];
};

describe("RES7-XV-PL022-OBLOUK: prodloužení rovinné plochy přes oblouk – pás přesně platný, jeden verdikt", () => {
  for (const continuity of ["G2", "G1"] as const) {
    it(`90° oblouk R10 (vypouklý roh), délka 10, ${continuity}: pás = výseč mezikruží R10–R20 (235,619 mm²), přesně platné, STEP po načtení 0 vadných`, async () => {
      const feats = rounded();
      const pre = await build(feats);
      const e = edgeNear(pre.body, [50 + 10 * D45, 30 + 10 * D45, 0]);
      expect(pre.body.edges[e].geomType).toBe("CIRCLE");
      const x = await build([...feats, ext(feats, "surf.extendEdge", { edges: [e], length: 10, continuity })]);
      expect(x.last.ok, x.last.error).toBe(true);
      expect(x.last.warning ?? "").toBe("");
      const chk = exactCheck(x.body);
      expect(chk).toMatchObject({ valid: true, badFaces: 0 });
      expect(area(x.body) - area(pre.body)).toBeCloseTo(Q(10, 20), 6);
      // pás leží v téže rovině (z = 0) a je ohraničen přesnou soustřednou kružnicí R20
      const bb = x.body.boundingBox.bounds;
      expect(bb[1][0]).toBeCloseTo(70, 6);
      expect(bb[1][1]).toBeCloseTo(50, 6);
      expect(Math.abs(bb[1][2]) + Math.abs(bb[0][2])).toBeLessThan(1e-9);
      const st = await reload(x.body);
      expect(st.x).toMatchObject({ valid: true, badFaces: 0, faces: chk.faces });
      expect(st.area).toBeCloseTo(area(x.body), 4);
    }, 120_000);
  }

  it("vydutý oblouk (roh oříznutý kružnicí R10, ponechat vnějšek), délka 4: pás k ose oblouku = výseč R10–R6, přesně platné", async () => {
    const sk = sketch([{ id: id(), type: "rect", cx: 30, cy: 20, w: 60, h: 40, r: 0, angle: 0 }]);
    const cut = sketch([{ id: id(), type: "circle", cx: 60, cy: 40, r: 10 }]);
    const feats = [sk, cut, ext([sk, cut], "surf.planar", { sketchId: sk.id })];
    feats.push(ext(feats, "surf.trimSketch", { sketchId: cut.id, keep: "outside" }));
    const pre = await build(feats);
    const e = edgeNear(pre.body, [60 - 10 * D45, 40 - 10 * D45, 0]);
    expect(pre.body.edges[e].geomType).toBe("CIRCLE");
    const x = await build([...feats, ext(feats, "surf.extendEdge", { edges: [e], length: 4, continuity: "G2" })]);
    expect(x.last.ok, x.last.error).toBe(true);
    expect(x.last.warning ?? "").toBe("");
    expect(exactCheck(x.body).valid).toBe(true);
    expect(area(x.body) - area(pre.body)).toBeCloseTo(Q(10, 6), 6);
    expect((await reload(x.body)).x.valid).toBe(true);
  }, 120_000);

  it("otvor (uzavřená kružnice R10) a přímá hrana: mezikruží R10–R6 a obdélník 40 × 5, přesně platné", async () => {
    const sk = sketch([{ id: id(), type: "rect", cx: 30, cy: 20, w: 60, h: 40, r: 0, angle: 0 }]);
    const hole = sketch([{ id: id(), type: "circle", cx: 30, cy: 20, r: 10 }]);
    const feats = [sk, hole, ext([sk, hole], "surf.planar", { sketchId: sk.id })];
    feats.push(ext(feats, "surf.trimSketch", { sketchId: hole.id, keep: "outside" }));
    const pre = await build(feats);
    const eh = edgeNear(pre.body, [40, 20, 0]);
    const el = edgeNear(pre.body, [60, 20, 0]);
    expect(pre.body.edges[el].geomType).toBe("LINE");
    const x = await build([...feats, ext(feats, "surf.extendEdge", { edges: [eh, el], length: 4, continuity: "G1" })]);
    expect(x.last.ok, x.last.error).toBe(true);
    expect(x.last.warning ?? "").toBe("");
    expect(exactCheck(x.body).valid).toBe(true);
    expect(area(x.body) - area(pre.body)).toBeCloseTo(Math.PI * (100 - 36) + 40 * 4, 5);
    expect((await reload(x.body)).x.valid).toBe(true);
  }, 120_000);

  it("obecná křivka (B-spline hrana) rovinné plochy: pás v téže rovině, přesně platný i po sešití", () => {
    const pts: Vec3[] = [[0, 0, 0], [15, 5, 0], [30, -3, 0], [45, 4, 0], [60, 0, 0]];
    const spline = r.makeBSplineApproximation(pts.map((p) => new r.Vector(p)));
    const face = r.makeFace(r.assembleWire([spline, r.makeLine([60, 0, 0], [60, 40, 0]), r.makeLine([60, 40, 0], [0, 40, 0]), r.makeLine([0, 40, 0], [0, 0, 0])]));
    const e = face.edges.findIndex((x) => x.geomType === "BSPLINE_CURVE");
    expect(e).toBeGreaterThanOrEqual(0);
    for (const cont of [2, 1] as const) {
      const s = extensionStrip(face, e, 5, cont);
      expect(s.strip.geomType).toBe("PLANE");
      expect(exactCheck(s.strip).valid).toBe(true);
      const bb = s.strip.boundingBox.bounds; // obálka OCCT včetně tolerance
      expect(Math.abs(bb[1][2]) + Math.abs(bb[0][2])).toBeLessThan(1e-6);
      expect(bb[0][1]).toBeLessThan(-5);
      expect(r.measureArea(s.strip)).toBeGreaterThan(5 * 60 * 0.95);
      const sewn = sew([face, s.strip], 1e-3);
      expect(exactCheck(sewn)).toMatchObject({ valid: true, faces: 2 });
    }
  }, 60_000);

  it("jeden verdikt: B-spline pás proložený body (dřívější stavba) sešitý s rovinou → zpřesní se na přesně platný, jinak ⚠ – nikdy tiché ✓", () => {
    const plate = r.makeFace(r.assembleWire([
      r.makeLine([0, 0, 0], [50, 0, 0]),
      r.makeThreePointArc([50, 0, 0], [50 + 10 * D45, 10 - 10 * D45, 0], [60, 10, 0]),
      r.makeLine([60, 10, 0], [60, 40, 0]),
      r.makeLine([60, 40, 0], [0, 40, 0]),
      r.makeLine([0, 40, 0], [0, 0, 0]),
    ]));
    // dřívější pás: řada bodů oblouku a řada posunutá o 10 radiálně, B-spline proložení (aproximace kružnice)
    const c: Vec3 = [50, 10, 0];
    const rows: Vec3[][] = [[], []];
    const t: number[] = [];
    for (let i = 0; i <= 32; i++) {
      const a = -Math.PI / 2 + (Math.PI / 2) * (i / 32);
      const u: Vec3 = [Math.cos(a), Math.sin(a), 0];
      rows[0].push(V3.add(c, V3.mul(u, 10)));
      rows[1].push(V3.add(c, V3.mul(u, 20)));
      t.push(i / 32);
    }
    const strip = faceOf(surfaceFromRows(rows.map((row) => curveData(interpCurve(row, t)))));
    const sewn = sew([plate, strip], 1e-3);
    takeFeatureNotes();
    const [out] = exactExtendParts([sewn], [true]);
    const notes = takeFeatureNotes();
    const ok = exactCheck(out).valid;
    expect(ok || notes.some((m) => /neprošel přesnou kontrolou/.test(m))).toBe(true);
    if (!ok) expect(notes[0]).toMatch(/vadných ploch \d+ z \d+/);
  }, 60_000);
});

describe("RES7-XV-PL022-OBLOUK: cesta textem – prvek ✓ a kontrola přesně platné (týž verdikt), export bez ⚠ geom.exact-invalid", () => {
  it("otevřít plochu → prodloužit plochu E… 10 G2 → upravit na G1: kontrola přesně valid=1, export step jen ⚠ volné plochy, soubory po otevření přesně platné", { timeout: 300_000 }, async () => {
    // volná plocha + těleso (kvádr stranou) – jako zkoumaný model (těleso + volné plochy)
    const box: Feature = { id: id(), name: "Kvádr 1", type: "box", size: [20, 20, 20], position: [100, 0, 0], centered: false, mode: "new" } as Feature;
    const feats = [box, ...rounded()];
    const pre = await build(feats);
    const e = edgeNear(pre.body, [50 + 10 * D45, 30 + 10 * D45, 0]);
    expect(pre.body.edges[e].geomType).toBe("CIRCLE");
    const doc = base(feats);
    const ws = new MemoryWorkspace();
    const h = { ...host(), inputs: memoryFileSource({ "plocha.mncad": new TextEncoder().encode(JSON.stringify(doc)) }) };
    const text = [
      'otevřít "plocha.mncad"',
      `prodloužit plochu E${e + 1} 10 G2`,
      "kontrola přesně",
      'export step "pg2"',
      'upravit "Prodloužit přes hranu (G1/G2)" continuity="G1"',
      "kontrola přesně",
      'export step "pg1"',
    ].join("\n");
    const rep = finalizeReport(await runReport(ws, text, h), { full: true });
    const full = rep.full ?? "";
    expect(full).not.toMatch(/geom\.exact-invalid|out\.reload-invalid|NEPLATNÉ/);
    expect(full.match(/^= L\d+ check .* valid=1 vcheck=exact/gm)?.length, full).toBe(2);
    expect(full).not.toMatch(/valid=0/);
    // soubor s volnými plochami: jediná výhrada ⚠ out.free-surfaces (plochy nejsou objemem – záměrně, beze změny); přesná
    // kontrola souboru prošla (žádné ⚠ geom.exact-invalid / ✗ out.reload-invalid), viz i znovuotevření níže
    expect(full.match(/⚠ L4,L7 ×2 out\.free-surfaces/g)?.length, full).toBe(1);
    expect(full).toMatch(/✓ L\d+ Prodloužit přes hranu \(G1\/G2\) \(ext\) · těleso platné \+ 2 volných ploch/);
    expect(full).not.toMatch(/⚠ L\d+ .*Prodloužit přes hranu/);
    const files = [...(h.files as MemoryFiles).files.values()].filter((f) => /\.step$/i.test(f.file.name));
    expect(files.length).toBe(2);
    // znovuotevření obou souborů: kontrola přesně 0 vadných, táž plocha volných ploch (pás = 235,619 mm²)
    for (const f of files) {
      const ws2 = new MemoryWorkspace();
      const h2 = { ...host(), inputs: memoryFileSource({ "zpet.step": f.data }) };
      const rep2 = finalizeReport(await runReport(ws2, 'otevřít "zpet.step"\nkontrola přesně', h2), { full: true });
      expect(rep2.full ?? "", f.file.name).toMatch(/^= L2 check .* valid=1 vcheck=exact/m);
      expect(rep2.full ?? "").not.toMatch(/NEPLATNÉ|exact-invalid/);
    }
  });
});
