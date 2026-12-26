/** TV27-01: hranol a jehlan s N hranami, klín, prstenec – objem a plocha proti vzorci, chybné zadání, text, STEP, zpětné čtení skriptu. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { parseAgentText } from "../agent";
import { buildDoc, buildShape } from "../build";
import { newExtFeature } from "../defaults";
import { docToScript } from "../doc-script";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import { expectedDims } from "../dim-check";
import { PRISM, PYRAMID, TORUS, WEDGE, circumR, primMeasure, primPreview, sizeFromR } from "./solids";

beforeAll(async () => {
  void readFileSync;
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

const doc = (features: Feature[]): CadDoc => ({ ...emptyDoc("T"), features });
const ext = (id: string, data: Record<string, unknown>): Feature => {
  const f = newExtFeature(doc([]), id) as Extract<Feature, { type: "ext" }>;
  return { ...f, data: { ...f.data, ...data } };
};
const run = async (fs: Feature[]) => {
  const res = await buildDoc(doc(fs));
  return { res, st: res.status[res.status.length - 1] };
};
const feat = (text: string): Extract<Feature, { type: "ext" }> => {
  const p = parseAgentText(text);
  expect(p.errors, text).toEqual([]);
  const op = p.ops.find((o) => o.k === "feature") as { feature: Feature };
  return op.feature as Extract<Feature, { type: "ext" }>;
};

describe("tvary proti vzorci", () => {
  for (const n of [3, 4, 5, 6, 7, 12, 36, 100])
    it(`hranol a jehlan ${n} hran: objem, plocha, rovné stěny`, async () => {
      for (const [id, data, faces] of [
        [PRISM, { n, size: 30, height: 20 }, n + 2],
        [PYRAMID, { n, size: 30, top: 0, height: 25 }, n + 1],
        [PYRAMID, { n, size: 30, top: 12, height: 25, sizeBy: "corners" }, n + 2],
      ] as [string, Record<string, unknown>, number][]) {
        const f = ext(id, data);
        const { res, st } = await run([f]);
        expect(st.ok, st.error).toBe(true);
        const m = primMeasure(id, f.type === "ext" ? f.data : {});
        expect(Math.abs(res.metrics!.volume / m.volume - 1)).toBeLessThan(1e-9);
        expect(Math.abs(res.metrics!.area / m.area - 1)).toBeLessThan(1e-9);
        expect(res.metrics!.faces).toBe(faces);
        const s = await buildShape(doc([f]));
        expect(s.body!.faces.every((x) => x.geomType === "PLANE")).toBe(true);
      }
    }, 60_000);

  it("klín ostrý i s horní plochou, prstenec", async () => {
    for (const [id, data, type] of [[WEDGE, {}, "PLANE"], [WEDGE, { top: 15 }, "PLANE"], [WEDGE, { top: 60 }, "PLANE"], [TORUS, { outer: 40, section: 8 }, "TORUS"]] as [string, Record<string, unknown>, string][]) {
      const f = ext(id, data);
      const { res, st } = await run([f]);
      expect(st.ok, st.error).toBe(true);
      const m = primMeasure(id, (f as { data: Record<string, unknown> }).data);
      expect(Math.abs(res.metrics!.volume / m.volume - 1)).toBeLessThan(1e-6);
      expect(Math.abs(res.metrics!.area / m.area - 1)).toBeLessThan(1e-6);
      expect((await buildShape(doc([f]))).body!.faces.every((x) => x.geomType === type)).toBe(true);
    }
  });

  it("STEP po zpětném načtení: totéž těleso", async () => {
    const f = ext(PRISM, { n: 6, size: 18, height: 7.5 });
    const { body: shape } = await buildShape(doc([f]));
    const back = (await r.importSTEP(shape!.blobSTEP())) as r.Shape3D;
    expect(r.measureVolume(back)).toBeCloseTo(primMeasure(PRISM, (f as { data: Record<string, unknown> }).data).volume, 6);
    expect(back.faces.length).toBe(8);
  });

  it("přepnutí druhu rozměru nemění tvar", () => {
    for (const n of [3, 6, 17]) for (const by of ["flats", "corners", "side"] as const) expect(circumR(n, sizeFromR(n, 10, by), by)).toBeCloseTo(10, 12);
  });

  it("náhled při tažení má stejné krajní body jako těleso", () => {
    const p = primPreview(PRISM, { n: 6, sizeBy: "flats", size: 30, height: 20, angle: 0 });
    const ys = p.positions.filter((_, i) => i % 3 === 1);
    expect(Math.max(...ys)).toBeCloseTo(15, 9);
  });
});

describe("chybné zadání česky", () => {
  it.each([
    [PRISM, { n: 2 }, /3 až 100/],
    [PRISM, { n: 101 }, /3 až 100/],
    [PRISM, { n: 5.5 }, /celé číslo/],
    [PRISM, { size: 0 }, /přes plochy/],
    [PRISM, { height: -1 }, /výška/],
    [PYRAMID, { top: 30 }, /to je hranol/],
    [PYRAMID, { top: -2 }, /záporný/],
    [WEDGE, { top: 40 }, /to je kvádr/],
    [TORUS, { outer: 16, section: 8 }, /zmizí díra/],
  ] as [string, Record<string, unknown>, RegExp][])("%s %j", async (id, data, re) => {
    const { st } = await run([ext(id, data)]);
    expect(st.ok).toBe(false);
    expect(st.error).toMatch(re);
  });
});

describe("text", () => {
  it("nhranol / hranol 6 hran / EN / DE dají totéž, hranol X Y Z zůstává kvádr", () => {
    const want = { n: 6, sizeBy: "flats", size: 18, height: 7.5 };
    for (const t of ["nhranol 6 18 7,5", "hranol 6 hran 18 7.5", "hranol 6 hran klíč 18 výška 7,5", "prism 6 18 7.5", "prisma 6 schlüsselweite 18 7,5"]) expect(feat(t).data, t).toMatchObject(want);
    expect(feat("hranol 10 20 30").type).toBe("box");
    expect(feat("nhranol 5 20 8 rohy").data).toMatchObject({ sizeBy: "corners" });
    expect(feat("nhranol 5 přes rohy 20 8 natočení 10").data).toMatchObject({ sizeBy: "corners", size: 20, angle: 10 });
  });
  it("jehlan, klín, prstenec; poloha, osa, operace, těleso", () => {
    expect(feat("jehlan 6 30 40 nahoře 10 v 1 2 3 odebrat")).toMatchObject({ ext: PYRAMID, data: { n: 6, top: 10, at: [1, 2, 3], mode: "cut" } });
    expect(feat("klín 40 20 10 nahoře 15 osa X")).toMatchObject({ ext: WEDGE, data: { x: 40, top: 15, axis: { kind: "axis", axis: "X" } } });
    expect(feat("prstenec 40 8 na střed plochy F3 osa plocha F3")).toMatchObject({ ext: TORUS, data: { atRef: { kind: "face", index: 2 }, axis: { kind: "faceNormal" } } });
    expect(feat('nhranol 6 18 7 nové těleso "Hlava"')).toMatchObject({ body: "Hlava", data: { mode: "new" } });
  });
  it.each(["nhranol 2 18 7", "nhranol 6 18", "nhranol 6 18 7 9", "nhranol 6 18 7 banán", "prstenec 10 8", "jehlan 4 30 40 nahoře x"])("chyba: %s", (t) => {
    const p = parseAgentText(t);
    expect(p.errors.length).toBe(1);
  });
  it("dokument → skript → dokument beze ztráty", async () => {
    const f = [feat("nhranol 6 18 7,5"), feat("jehlan 4 10 12 v 0 0 7,5"), { ...feat("prstenec 40 8 v 100 0 0 nové"), body: "Těleso 2" }];
    const script = docToScript(doc(f));
    const back = parseAgentText(typeof script === "string" ? script : (script as { text: string }).text);
    expect(back.errors).toEqual([]);
    const datas = back.ops.filter((o) => o.k === "feature").map((o) => (o as unknown as { feature: { data: unknown } }).feature.data);
    expect(datas[0]).toMatchObject({ n: 6, size: 18, height: 7.5 });
    expect(datas, script.text).toHaveLength(3);
    expect(script.text).toMatch(/^nhranol 6 18 7\.5/m);
    expect(script.notes).toEqual([]);
  });
});

it("výkres šestihranu: chce rozměr přes plochy a výšku", () => {
  const d = doc([ext(PRISM, { n: 6, size: 18, height: 7.5 })]);
  const labels = expectedDims(d, null).map((e) => e.value);
  expect(labels).toContain(18);
  expect(labels).toContain(7.5);
});

it("hlava na dříku drží na ploše po změně rozměru (asociativní poloha)", async () => {
  const shaft = (h: number): Feature => ({ id: "s", name: "Dřík", type: "cylinder", radius: 6, height: h, position: [0, 0, 0], axis: "Z", mode: "new" });
  const base = await buildShape(doc([shaft(40)]));
  const top = base.body!.faces.findIndex((f) => f.geomType === "PLANE" && f.center.z > 39);
  const head = ext(PRISM, { n: 6, size: 18, height: 7.5, mode: "add", atRef: { kind: "face", index: top }, axis: { kind: "faceNormal", ref: { kind: "face", index: top } } });
  for (const h of [40, 65]) {
    const { res, st } = await run([shaft(h), head]);
    expect(st.ok, st.error).toBe(true);
    expect(res.metrics!.bbox[1][2]).toBeCloseTo(h + 7.5, 4);
  }
});
