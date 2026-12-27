/** Tolerance kóty ve 2D (DD27-13): všechna znaménka, uložení a meze textem, zpětné čtení z DXF, DWG a PDF, cizí zápisy v textu. */
import { describe, expect, it } from "vitest";
import { fmtDimTol, type DimTol } from "../../w27znacky/tolerance";
import { applyDraftText } from "../agent";
import { dimGeom } from "../annot/kinds-annot";
import type { DDimension } from "../annot/types";
import { emptyDraftDoc } from "../doc";
import { draftExport, draftImport, DXF_VERSIONS, type DraftExportVersion } from "../io";
import type { DraftModel } from "../model";
import type { CadDoc } from "../../types";
import { nodePdfJs } from "../../w25fronta18/node-pdfjs";
import { dimLook, readDimTol, writeDimTol } from "./dim-tol2d";

const run = async (text: string, doc: CadDoc = emptyDraftDoc("t")) => {
  const r = await applyDraftText(doc, text, {});
  return { d: r.doc as CadDoc, m: (r.doc as CadDoc).draft!, log: r.log.join("\n"), data: r.results.at(-1)?.data as { tolerances?: Record<string, unknown>[] } };
};
const ok = async (text: string, doc?: CadDoc) => {
  const x = await run(text, doc);
  expect(x.log).not.toContain("✗");
  return x;
};
const dim = (m: DraftModel, i = 0) => m.entities.filter((e) => e.type === "dimension")[i] as unknown as DDimension;
const back = async (m: DraftModel, f: "dxf" | "dwg", version?: DraftExportVersion) => {
  const x = await draftExport(m, f, { name: "t", version });
  return (await draftImport(x.name, x.data)).model;
};
/** zápis → tolerance a co má být na výkresu: hodnota, nahoře, dole */
const CASES: [string, DimTol, string, string?, string?][] = [
  ["±0,1", { kind: "sym", v: 0.1 }, "60±0,1"],
  ['"+0,2 -0,1"', { kind: "dev", upper: 0.2, lower: -0.1 }, "60", "+0,2", "−0,1"],
  ['"+0,30/+0.1"', { kind: "dev", upper: 0.3, lower: 0.1 }, "60", "+0,3", "+0,1"],
  ['"−0,05/−0,15"', { kind: "dev", upper: -0.05, lower: -0.15 }, "60", "−0,05", "−0,15"],
  ['"+0,021 0"', { kind: "dev", upper: 0.021, lower: 0 }, "60", "+0,021", "0"],
  ['"0 -0,2"', { kind: "dev", upper: 0, lower: -0.2 }, "60", "0", "−0,2"],
  ["H7", { kind: "fit", code: "H7" }, "60 H7"],
  ["H7/g6", { kind: "fit", code: "H7/g6" }, "60 H7/g6"],
  ['"meze 60,2 59,9"', { kind: "limits", max: 60.2, min: 59.9 }, "", "60,2", "59,9"],
];

describe("tolerance kóty ve 2D", () => {
  it("každý zápis: přečte se stejná tolerance a kresba ukazuje totéž", async () => {
    for (const [s, tol, main, up, lo] of CASES) {
      const { m } = await ok(`kóta-lineární 0,0 60,0 30,20; tolerance-kóty e1 ${s}`);
      expect(readDimTol(m, dim(m)), s).toMatchObject({ tol, nominal: 60, inText: false });
      expect(dimLook(m, dim(m)), s).toEqual({ main, ...(up ? { up, lo } : {}) });
    }
  });
  it("DXF i DWG: stejná hodnota a znaménka po zpětném načtení ve všech verzích", async () => {
    let t = "";
    CASES.forEach(([s], i) => (t += `kóta-lineární 0,${i * 30} 60,${i * 30} 30,${i * 30 + 20}; tolerance-kóty last ${s}; `));
    const { m } = await ok(t);
    const all: ["dxf" | "dwg", DraftExportVersion][] = [...DXF_VERSIONS.map((v): ["dxf", DraftExportVersion] => ["dxf", v]), ...DXF_VERSIONS.filter((v) => v !== "R12").map((v): ["dwg", DraftExportVersion] => ["dwg", v])];
    for (const [f, v] of all) {
      const b = await back(m, f, v);
      CASES.forEach(([s, tol, main, up, lo], i) => {
        const r = readDimTol(b, dim(b, i)).tol!;
        expect(r, `${f} ${v} ${s} ${JSON.stringify(dim(b, i))}`).toBeTruthy();
        expect(fmtDimTol(r), `${f} ${v} ${s}`).toBe(fmtDimTol(tol));
        expect(r.kind).toBe(tol.kind);
        expect(dimLook(b, dim(b, i)), `${f} ${v} ${s}`).toEqual({ main, ...(up ? { up, lo } : {}) });
      });
    }
  }, 60000);
  it("importovaná kóta: změna, odebrání a znovu uložení", async () => {
    for (const f of ["dxf", "dwg"] as const) {
      const a = await ok('kóta-lineární 0,0 60,0 30,20; tolerance-kóty e1 "+0,2 -0,1"');
      const b = await back(a.m, f);
      const doc = { ...emptyDraftDoc("b"), draft: b };
      const c = await ok(`tolerance-kóty ${dim(b).id} "-0,1 -0,3"`, doc);
      expect(readDimTol(await back(c.m, f), dim(c.m)).tol, f).toEqual({ kind: "dev", upper: -0.1, lower: -0.3 });
      const z = await back((await ok(`tolerance-kóty ${dim(b).id} bez`, c.d)).m, f);
      expect(readDimTol(z, dim(z)).tol, f).toBeNull();
      expect(dimLook(z, dim(z))).toEqual({ main: "60" });
    }
  });
  it("PDF ukazuje hodnotu i znaménka jako text", async () => {
    const x = await ok('kóta-lineární 0,0 60,0 30,20; tolerance-kóty e1 "+0,2 -0,1"; kóta-lineární 0,-40 60,-40 30,-20; tolerance-kóty last "-0,05 -0,15"; kóta-lineární 0,-80 60,-80 30,-60; tolerance-kóty last H7; tisk model pdf A4 měřítko 1:1');
    const b64 = (x.data as unknown as { file: { base64: string } }).file.base64;
    const { lib, docOptions } = (await nodePdfJs()) as { lib: { getDocument: (o: object) => { promise: Promise<{ getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: { str?: string }[] }> }> }> } }; docOptions?: object };
    const pdf = await lib.getDocument({ ...docOptions, data: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) }).promise;
    const s = (await (await pdf.getPage(1)).getTextContent()).items.map((i) => i.str).join(" ").replace(/\s+/g, "").replace(/[–−]/g, "-");
    for (const t of ["+0,2", "-0,1", "-0,05", "-0,15", "60H7"]) expect(s).toContain(t);
  });
  it("bez uvozovek, desetinná tečka, víc kót najednou, meze slovem", async () => {
    const x = await ok("kóta-lineární 0,0 60,0 30,20; kóta-lineární 0,0 0,40 -20,20; tolerance-kóty e1 e2 +0.2 -0.1");
    expect([0, 1].map((i) => readDimTol(x.m, dim(x.m, i)).tol)).toEqual(Array(2).fill({ kind: "dev", upper: 0.2, lower: -0.1 }));
    expect(readDimTol((await ok("tolerance-kóty e1 0 -0,1", x.d)).m, dim((await ok("tolerance-kóty e1 0 -0,1", x.d)).m)).tol).toEqual({ kind: "dev", upper: 0, lower: -0.1 });
    const l = await ok("tolerance-kóty e1 meze 60,2 59,9", x.d);
    expect(l.data.tolerances![0]).toMatchObject({ id: "e1", nominal: 60, kind: "limits", upper: 0.2, lower: -0.1 });
    const r = await ok("tolerance-kóty e1 vypsat", l.d);
    expect(r.log).toMatch(/e1: 60 \(60,2\/59,9\)/);
    expect(r.m).toBe(l.m);
  });
  it("nesmysl odmítne a kótu nechá", async () => {
    for (const t of ["±40", "Z99", '"meze 59 61 5"', '"+0,1 +0,1"']) {
      const x = await run(`kóta-lineární 0,0 60,0 30,20; tolerance-kóty e1 ${t}`);
      expect(x.log, t).toContain("✗");
      expect(dim(x.m).overrides, t).toBeUndefined();
    }
  });
  it("měřítko kóty (DIMLFAC): meze a uložení se počítají z hodnoty, kterou kóta ukazuje", async () => {
    const { m } = await ok("kóta-lineární 0,0 30,0 15,20");
    const e = { ...dim(m), overrides: { dimlfac: 2 } } as DDimension;
    const n = writeDimTol(m, e, { kind: "limits", max: 60.2, min: 59.9 });
    expect(dimLook(m, n)).toEqual({ main: "", up: "60,2", lo: "59,9" });
    expect(readDimTol(m, n).tol).toEqual({ kind: "limits", max: 60.2, min: 59.9 });
  });
  it("styl s tolerancí: u kóty jde vypnout i přepnout; přípona stylu zůstane", async () => {
    const { m: m0 } = await ok("kóta-lineární 0,0 60,0 30,20");
    const e = { ...dim(m0), style: "TOL" } as DDimension;
    const m = { ...m0, dimStyles: [{ name: "TOL", dimtol: true, dimtp: 0.1, dimtm: 0.2, dimtdec: 1, dimpost: "<> mm", dimdsep: "," }] } as DraftModel;
    expect(readDimTol(m, e).tol).toEqual({ kind: "dev", upper: 0.1, lower: -0.2 });
    expect(dimLook(m, writeDimTol(m, e, null)).main).toBe("60 mm");
    const h = writeDimTol(m, e, { kind: "fit", code: "H7" });
    expect(dimLook(m, h).main).toBe("60 H7 mm");
    expect(readDimTol(m, h).tol).toEqual({ kind: "fit", code: "H7" });
    expect(dimLook(m, writeDimTol(m, h, { kind: "limits", max: 60.1, min: 60 }))).toEqual({ main: " mm", up: "60,1", lo: "60,0" });
  });
  it("cizí výkres s tolerancí v textu: přečte se, při změně se nezdvojí a ostatní text zůstane", async () => {
    const { m } = await ok("kóta-lineární 0,0 60,0 30,20");
    const T: [string, DimTol, string | undefined][] = [
      ["<> H7", { kind: "fit", code: "H7" }, undefined],
      ["60 h6", { kind: "fit", code: "h6" }, undefined],
      ["<>{\\H0.7x;\\S+0,2^-0,1;}", { kind: "dev", upper: 0.2, lower: -0.1 }, undefined],
      ["4x <>%%p0.1", { kind: "sym", v: 0.1 }, "4x <>"],
      ["<> -0,1 -0,3 BROUSIT", { kind: "dev", upper: -0.1, lower: -0.3 }, "<> BROUSIT"],
    ];
    for (const [text, tol, rest] of T) {
      const e = { ...dim(m), text } as DDimension;
      expect(readDimTol(m, e), text).toMatchObject({ tol, inText: true });
      const n = writeDimTol(m, e, { kind: "dev", upper: 0.3, lower: 0.1 });
      expect(n.text, text).toBe(rest);
      expect(readDimTol(m, n), text).toMatchObject({ tol: { kind: "dev", upper: 0.3, lower: 0.1 }, inText: false });
      expect(dimLook(m, n), text).toMatchObject({ up: "+0,3", lo: "+0,1" });
    }
    // přepsané číslo se nemění, tolerance se připíše k němu
    const fake = { ...dim(m), text: "75" } as DDimension;
    const n = writeDimTol(m, fake, { kind: "dev", upper: 0.2, lower: 0 });
    expect(dimLook(m, n)).toEqual({ main: "75", up: "+0,2", lo: "0" });
    expect(readDimTol(m, n).tol).toEqual({ kind: "dev", upper: 0.2, lower: 0 });
    expect(writeDimTol(m, n, null).text).toBe("75");
    expect(() => writeDimTol(m, fake, { kind: "limits", max: 61, min: 60 })).toThrow("přepsaný");
  });
  it("průměr, poloměr a úhel", async () => {
    const { m } = await ok("kružnice 0,0 10; kóta-průměr e1@10,0 20,20; tolerance-kóty last H7; kóta-poloměr e1@10,0 20,-20; tolerance-kóty last ±0,2; úsečka 0,0 50,0; úsečka 0,0 40,40; kóta-úhlová e4@30,0 e5@30,30 35,15; tolerance-kóty last ±0,5");
    expect(dimLook(m, dim(m, 0)).main).toBe("⌀20 H7");
    expect(dimLook(m, dim(m, 1)).main).toBe("R10±0,2");
    expect(readDimTol(m, dim(m, 2))).toMatchObject({ angular: true, tol: { kind: "sym", v: 0.5 } });
    expect(dimLook(m, dim(m, 2)).main).toMatch(/45°±0,5/);
    expect(() => writeDimTol(m, dim(m, 2), { kind: "fit", code: "H7" })).toThrow("úhlová");
    expect(dimGeom(dim(m, 2), { model: m }).measured).toBeCloseTo(45, 6);
  });
  it("palcový výkres: pole ISO se bere z milimetrů", async () => {
    const x = await run("kóta-lineární 0,0 1,0 0.5,0.5; tolerance-kóty e1 H7", emptyDraftDoc("in", { units: "in" }));
    expect(x.log).toMatch(/H7: \+0,021\/0 mm/);
  });
});
