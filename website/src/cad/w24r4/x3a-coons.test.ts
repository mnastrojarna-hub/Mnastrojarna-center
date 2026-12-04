/**
 * Vlna 24, kolo 4, stopa x3a – TXT-01: záplata rohu setbacku jako Coonsova plocha, jejíž hranice JSOU oblouky průřezů
 * zaoblení a kuželosečky na rovinách rohu (izočáry B-splajnu). Model přesně platný (BRepCheck přesnou metodou), STEP po
 * zpětném načtení bez vadných ploch, G1 k zaoblením i rovinám, rychlost do 2 s na roh. Srovnání s dřívější záplatou
 * (MakeFilling, přibližné hranice – vynucená přes `setbackDebug.forceFill`): objem, odchylka plochy, soubor.
 * Neutrální geometrie: kvádr 60 × 40 × 20, kvádr + válec.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc, clearBuildCache } from "../build";
import { exactCheck } from "../check";
import { writeStepFile } from "../formats/export";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import { lastSetbackReport, setbackDebug } from "../feat/fillet-shapes";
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

type FilletF = Extract<Feature, { type: "fillet" }>;
const BOX: Feature = { id: "A", name: "A", type: "box", size: [60, 40, 20], position: [0, 0, 0], centered: false, mode: "new" };
const doc = (features: Feature[]): CadDoc => ({ ...emptyDoc("t"), features });
const fil = (p: Partial<FilletF>): FilletF => ({ id: "f", name: "f", type: "fillet", radius: 2, edges: "all", ...p });
/** hrany kvádru (stejné pořadí jako v modelu) */
const boxEdges = () => r.makeBox([0, 0, 0], [60, 40, 20]).edges;
const at0 = () => boxEdges().map((e, i) => (Math.hypot(e.startPoint.x, e.startPoint.y, e.startPoint.z) < 1e-6 || Math.hypot(e.endPoint.x, e.endPoint.y, e.endPoint.z) < 1e-6 ? i : -1)).filter((i) => i >= 0);

async function run(f: Partial<FilletF>, opt: { old?: boolean; base?: Feature[] } = {}) {
  clearBuildCache();
  setbackDebug.forceFill = !!opt.old;
  try {
    const res = await buildDoc(doc([...(opt.base ?? [BOX]), fil(f)]));
    const st = res.status.find((s) => s.id === "f");
    const body = res.body as r.Shape3D;
    const back = (await r.importSTEP(new Blob([writeStepFile(body) as BlobPart]))) as r.Shape3D;
    const file = exactCheck(back);
    return { ok: !!st?.ok, err: st?.error, warn: st?.warning, rep: { ...lastSetbackReport }, body, faces: body.faces.length, vol: r.measureVolume(body), valid: exactCheck(body).valid, fileValid: file.valid, fileBad: file.badFaces, fileFaces: file.faces, fileVol: r.measureVolume(back) };
  } finally {
    setbackDebug.forceFill = false;
  }
}

/** záplata u vrcholu (0, 0, 0) */
const patchAt0 = (body: r.Shape3D) => body.faces.find((fc) => (fc.geomType === "BSPLINE_SURFACE" || fc.geomType === "BEZIER_SURFACE") && fc.boundingBox.bounds[1].every((x) => x < 15))!;
/** největší / průměrná vzdálenost bodů plochy `a` (mřížka u, v) od plochy `b` */
function deviation(a: r.Face, b: r.Face, n = 10) {
  let max = 0;
  let sum = 0;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const p = a.pointOnSurface(i / n, j / n);
      const d = r.measureDistanceBetween(r.makeVertex([p.x, p.y, p.z]), b);
      max = Math.max(max, d);
      sum += d;
    }
  return { max, avg: sum / (n + 1) ** 2 };
}

describe("TXT-01 (x3a): setback – Coonsova záplata s přesnými hranicemi", () => {
  it("R3 / setback 6 na všech hranách: model přesně platný, STEP po načtení 0 z 26 vadných ploch, G1, do 2 s na roh; dřívější záplata 8/26", { timeout: 300_000 }, async () => {
    const a = await run({ kind: "setback", radius: 3, setback: 6 });
    expect(a.ok, a.err).toBe(true);
    expect(a.rep.corners).toBe(8);
    expect(a.rep.exact).toBe(8);
    expect(a.rep.g0).toBe(0); // hranice přesné – žádná odchylka okraje záplaty
    expect(a.rep.g1).toBeLessThan(0.005); // rad
    expect(a.rep.ms! / a.rep.corners).toBeLessThan(2000);
    expect(a.valid).toBe(true);
    expect(a.faces).toBe(26);
    expect(a.fileValid).toBe(true);
    expect(a.fileBad).toBe(0);
    expect(a.fileFaces).toBe(26);
    expect(Math.abs(a.fileVol - a.vol)).toBeLessThan(1e-3);
    // dřívější záplata (MakeFilling): model platný, soubor 8 z 26 vadných ploch
    const b = await run({ kind: "setback", radius: 3, setback: 6 }, { old: true });
    expect(b.valid).toBe(true);
    expect(b.fileValid).toBe(false);
    expect(b.fileBad).toBe(8);
    // srovnatelný tvar: objem do 0,2 % celku (rozdíl jen v rozích), odchylka plochy do 0,5 mm (průměr do 0,1 mm)
    expect(Math.abs(a.vol - b.vol) / b.vol).toBeLessThan(0.002);
    const dv = deviation(patchAt0(a.body), patchAt0(b.body));
    expect(dv.max).toBeLessThan(0.5);
    expect(dv.avg).toBeLessThan(0.1);
  });

  it("R2/4, R5/8, R3/4 (setback blízko poloměru), R3/9: přesně platné, STEP bez vadných ploch", { timeout: 300_000 }, async () => {
    for (const [R, s] of [[2, 4], [5, 8], [3, 4], [3, 9]]) {
      const a = await run({ kind: "setback", radius: R, setback: s });
      expect(a.ok, `R${R}/${s}: ${a.err}`).toBe(true);
      expect(a.rep.exact, `R${R}/${s}`).toBe(8);
      expect(a.rep.g1, `R${R}/${s}`).toBeLessThan(0.005);
      expect(a.valid, `R${R}/${s}`).toBe(true);
      expect(a.fileValid, `R${R}/${s}`).toBe(true);
      expect(a.fileBad, `R${R}/${s}`).toBe(0);
    }
  });

  it("setback = poloměr u pravoúhlého rohu: výchozí kulový roh je přesně ta záplata (stejný objem jako běžné zaoblení)", { timeout: 120_000 }, async () => {
    const a = await run({ kind: "setback", radius: 3, setback: 3 });
    expect(a.rep.sphere).toBe(8);
    expect(a.rep.corners).toBe(8);
    expect(a.fileValid).toBe(true);
    clearBuildCache();
    const plain = await buildDoc(doc([BOX, fil({ radius: 3 })]));
    expect(a.vol).toBeCloseTo(plain.metrics!.volume, 6);
  });

  it("jeden roh, vlastní setback u vrcholů, nestejné poloměry hran (radii): přesně platné, STEP bez vadných ploch", { timeout: 300_000 }, async () => {
    const one = await run({ kind: "setback", radius: 3, setback: 6, edges: at0() });
    expect(one.rep).toMatchObject({ corners: 1, exact: 1 });
    expect(one.faces).toBe(10);
    expect(one.fileValid && one.fileBad === 0).toBe(true);
    const per = await run({ kind: "setback", radius: 3, setback: 6, setbacks: [{ at: { kind: "xyz", p: [0, 0, 0] }, d: 8 } as never, { at: { kind: "xyz", p: [60, 40, 20] }, d: 4 } as never] });
    expect(per.rep).toMatchObject({ corners: 8, exact: 8 });
    expect(per.fileValid && per.fileBad === 0).toBe(true);
    // poloměry podle směru hrany: X → R3, Y → R4, Z → R5; setback 7 ≥ největší poloměr rohu
    const radii = Object.fromEntries(boxEdges().map((e, i) => [String(i), Math.abs(e.startPoint.x - e.endPoint.x) > 1 ? 3 : Math.abs(e.startPoint.y - e.endPoint.y) > 1 ? 4 : 5]));
    const un = await run({ kind: "setback", radius: 3, setback: 7, radii });
    expect(un.ok, un.err).toBe(true);
    expect(un.rep).toMatchObject({ corners: 8, exact: 8 });
    expect(un.rep.g1).toBeLessThan(0.005);
    expect(un.valid).toBe(true);
    expect(un.fileValid && un.fileBad === 0).toBe(true);
    // setback menší než největší poloměr rohu → pravdivá chyba
    const small = await run({ kind: "setback", radius: 3, setback: 4.5, radii });
    expect(small.ok).toBe(false);
    expect(small.err).toMatch(/příliš malý/);
  });

  it("kvádr + válec: rohy kvádru se záplatou, vrcholy s oblouky válce pravdivě s výchozím zaoblením (upozornění)", { timeout: 300_000 }, async () => {
    const CYL: Feature = { id: "C", name: "C", type: "cylinder", radius: 8, height: 20, position: [60, 20, 0], axis: "Z", mode: "add" };
    const a = await run({ kind: "setback", radius: 2, setback: 4 }, { base: [BOX, CYL] });
    expect(a.ok, a.err).toBe(true);
    expect(a.rep).toMatchObject({ corners: 8, exact: 8 });
    expect(a.warn).toMatch(/hrany nejsou přímé/);
    expect(a.valid).toBe(true);
    expect(a.fileValid && a.fileBad === 0).toBe(true);
  });
});
