/**
 * Vlna 24, kolo 3, stopa u – regresní testy se skutečným jádrem.
 * - GUI-B06: zrcadlení podle základní roviny s posunutím (pole „Posunutí roviny“) i přes PlaneDef „base“ dá stejný výsledek.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import { entityInfo } from "../inspect";
import { basePlanePosition } from "../refs";
import { refInfo } from "../ref-resolve";
import { newExtFeature } from "../defaults";
import { VIEW_ANGLES, basisOf, fitCamera, softRender, type SoftItem } from "../soft-render";
import { holeFromFace, threadFromFace } from "../face-preset";
import { emptyDoc, type Feature } from "../types";
import "../ext/index";
import "../feat/index";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");

describe("stopa u – jádro", () => {
  beforeAll(async () => {
    const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => WASM, print: () => undefined, printErr: () => undefined });
    r.setOC(oc as never);
  }, 60_000);
  const box: Feature = { id: "b", name: "Kvádr", type: "box", size: [5, 10, 10], position: [0, 0, 0], centered: false, mode: "add" } as Feature;

  it("GUI-B06: Posunutí roviny u základní roviny posune zrcadlo (YZ, XZ, XY) a odpovídá převedené rovině base (XZ: normála −Y)", async () => {
    for (const [plane, axis] of [["YZ", 0], ["XZ", 1], ["XY", 2]] as const) {
      const m = (extra: object) => ({ id: "m", name: "Zrcadlení", type: "mirror", plane, offset: 10, keepOriginal: false, ...extra }) as Feature;
      const a = await buildDoc({ ...emptyDoc("t"), features: [box, m({})] });
      const bb = a.metrics!.bbox;
      // kvádr 0…size na ose → zrcadlo v 10 → 20−size…20
      const size = (box as { size: number[] }).size[axis];
      expect(bb[0][axis]).toBeCloseTo(20 - size, 6);
      expect(bb[1][axis]).toBeCloseTo(20, 6);
      // starší rovina „base“ (odsazení po normále) převedená na polohu na ose dá týž výsledek
      const legacyOffset = plane === "XZ" ? -10 : 10;
      expect(basePlanePosition(plane, legacyOffset)).toBe(10);
      const b = await buildDoc({ ...emptyDoc("t"), features: [box, m({ planeDef: { kind: "base", name: plane, offset: legacyOffset } })] });
      expect(b.metrics!.bbox[0][axis]).toBeCloseTo(bb[0][axis], 6);
      expect(b.metrics!.bbox[1][axis]).toBeCloseTo(bb[1][axis], 6);
    }
  }, 60_000);

  it("Q-U12a: popis všech hran hustého tělesa jedním průchodem – stejné údaje, řádově rychleji", () => {
    // deska s 20×20 otvory: přes 1 200 hran (jako rám z reportu), neutrální geometrie
    let plate = r.makeBaseBox(400, 400, 5) as r.Shape3D;
    const tools: r.Shape3D[] = [];
    for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) tools.push(r.makeCylinder(4, 20, [-190 + i * 20, -190 + j * 20, -5]) as r.Shape3D);
    plate = plate.cut(r.makeCompound(tools) as unknown as r.Shape3D);
    const n = plate.edges.length;
    expect(n).toBeGreaterThan(1100);
    const lists = { faces: plate.faces, edges: plate.edges };
    const t0 = performance.now();
    const fast = Array.from({ length: n }, (_, i) => entityInfo(plate, { kind: "edge", index: i }, undefined, lists));
    const tFast = performance.now() - t0;
    // starý způsob jen na vzorku 60 hran (celý by trval desítky sekund) – údaje musí souhlasit
    const t1 = performance.now();
    for (let i = 0; i < n; i += Math.ceil(n / 60)) expect(entityInfo(plate, { kind: "edge", index: i })).toEqual(fast[i]);
    const tSlowPer = (performance.now() - t1) / 60;
    // jedna hrana starým způsobem stojí řádově víc než celá hrana novým
    expect(tFast / n).toBeLessThan(tSlowPer / 5);
    expect(tFast).toBeLessThan(5000);
    console.log(`Q-U12a: ${n} hran novým způsobem ${Math.round(tFast)} ms; starým ~${Math.round(tSlowPer * n)} ms (odhad)`);
  }, 120_000);

  it("Q-X3: Kontrola geometrie v historii odkáže na přesnou kontrolu (odznak platnosti)", async () => {
    const chk = { id: "c", name: "Kontrola", type: "ext", ext: "adv.check", data: { strict: true } } as unknown as Feature;
    const res = await buildDoc({ ...emptyDoc("t"), features: [box, chk] });
    const st = res.status.find((x) => x.id === "c")!;
    expect(st.ok).toBe(true);
    expect(st.info).toMatch(/rychlá, BRepCheck/);
    expect(st.info).toMatch(/odznak platnosti/);
  }, 60_000);

  it("Q-U02: válcová plocha dá rozsah po ose a vnitřní / vnější → závit začne na čele, díra ve středu plochy", () => {
    // čep Ø20 od z=40 do z=70 s osovou dírou Ø6,8
    const pin = r.makeCylinder(10, 30, [0, 0, 40], [0, 0, 1]).cut(r.makeCylinder(3.4, 30, [0, 0, 40], [0, 0, 1]));
    const ctx = { body: pin, sketches: new Map(), features: [] };
    const res = pin.faces.map((f, index) => ({ type: f.geomType, g: refInfo(ctx, { kind: "face", index }).geo }));
    const cyl = res.filter((x) => x.type === "CYLINDRE");
    expect(cyl.length).toBe(2);
    const outer = threadFromFace(cyl.find((x) => x.g!.radius! > 5)!.g)!;
    expect(outer).toMatchObject({ axis: "Z", length: 30, designation: "M20", internal: false });
    expect(outer.position[2]).toBeCloseTo(40, 6);
    const inner = threadFromFace(cyl.find((x) => x.g!.radius! < 5)!.g)!;
    expect(inner).toMatchObject({ axis: "Z", length: 30, designation: "M8", internal: true });
    expect(inner.position[2]).toBeCloseTo(40, 6);
    // díra na horním čele: střed plochy z=70, osa Z, bez otočení; spodní čelo: flip
    const planes = res.filter((x) => x.type === "PLANE").map((x) => holeFromFace(x.g)!);
    expect(planes.find((p) => Math.abs(p.position[2] - 70) < 1e-6)).toMatchObject({ axis: "Z", flip: false });
    expect(planes.find((p) => Math.abs(p.position[2] - 40) < 1e-6)).toMatchObject({ axis: "Z", flip: true });
  });

  it("QA2-11: křivka průniku je v síti (lines) a softwarový náhled ji nakreslí", async () => {
    const bx: Feature = { id: "k", name: "Kvádr", type: "box", size: [40, 20, 10], position: [0, 0, 0], centered: false, mode: "new" } as Feature;
    const d0 = { ...emptyDoc("t"), features: [bx] };
    const sec = newExtFeature(d0, "surf.section");
    if (sec.type === "ext") sec.data = { ...sec.data, plane: "XY", offset: 5 };
    const red = async (features: Feature[], fill: boolean) => {
      const res = await buildDoc({ ...emptyDoc("t"), features });
      const m = res.mesh!;
      const it: SoftItem = { vertices: new Float32Array(m.vertices), normals: new Float32Array(m.normals), triangles: new Uint32Array(m.triangles), lines: new Float32Array(m.lines), faceGroups: new Int32Array(m.faceGroups), color: [185, 194, 204] };
      const basis = basisOf(VIEW_ANGLES.iso);
      const W = 320, H = 240;
      const out = new Uint8ClampedArray(W * H * 4);
      softRender({ width: W, height: H, items: [it], camera: fitCamera([it], basis, W, H), out, edgeColor: [255, 0, 0], fill } as never);
      let n = 0;
      for (let k = 0; k < W * H; k++) if (out[k * 4] > 200 && out[k * 4 + 1] < 60 && out[k * 4 + 2] < 60) n++;
      return { n, lines: m.lines.length / 6 };
    };
    const plain = await red([bx], true);
    const withCurve = await red([bx, sec], true);
    // 4 nové úsečky průniku (obvod v z = 5) – v síti i v obraze (viditelné jsou dvě strany ⇒ desítky pixelů navíc)
    expect(withCurve.lines).toBeGreaterThanOrEqual(plain.lines + 4);
    expect(withCurve.n - plain.n).toBeGreaterThan(60);
    const wire = await red([bx, sec], false);
    expect(wire.n).toBeGreaterThan(plain.n);
  });
});
