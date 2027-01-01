/**
 * Vlna 24, kolo 3, stopa t – tolerance, hlavička, uložení, závity (R9a/b/c, R10, R11, C5, C8, GUI-B02 / K6).
 * Neutrální geometrie (blok s dírami, trubka, válec) – žádná data zákazníků.
 */
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { parseAgentText } from "../agent";
import { buildDoc } from "../build";
import { partGeom } from "../drawing-dims-geom";
import { CUSTOM_THREAD_MAX, THREAD_CATALOG_MAX, threadByName } from "../defaults";
import { activeSheet, drawingStatus } from "../drawing-agent";
import { computeDrawing, runText } from "../drawing-dims-harness";
import { fmtDimTol, parseDimTol } from "../dim-tol";
import { exportDrawing } from "../drawing-export";
import { nearestPreferredFit, parseTolArg, titleTolMissing, tolGate, tolRuleIssues } from "../drawing-tolrules";
import { setLang } from "../i18n";
import { classInText, isThreadClass, threadClassError } from "../thread-spec";
import { emptyDoc, type CadDoc, type DrawingAnnotation, type Feature } from "../types";
import type { CodedError } from "../engine/codes";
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

beforeEach(() => {
  activeSheet.set(null, false);
  setLang("cs");
});

// horní plocha bloku „střed“ je v Z 15. Dřív začínaly obě díry v Z 30, tedy 15 mm ve vzduchu: M60×2 byla v tělese jen 5 mm hluboko
// a popis ↧20 tvrdil dílně něco jiného než model – viz zkouška „díra zadaná nad dílem“ níže.
/** neutrální blok: průchozí díra Ø20, závitová díra M60×2 (GUI-B02), list A3 dokótovaný generátorem */
const BLOCK = "nový díl Blok\nkvádr 120 120 30 střed\ndíra 20 skrz v -30 -30 15\ndíra M60×2 hloubka 20 v 20 20 15\nvýkres A3 pohledy přední,horní\nvýkres doplnit kóty";
const human = (d: CadDoc): CadDoc => ({ ...d, drawings: d.drawings?.map((x) => ({ ...x, by: "user" as const })) });
const anns = (d: CadDoc) => d.drawings![0].annotations as DrawingAnnotation[];
const issuesOf = async (d: CadDoc) => (await drawingStatus(d, computeDrawing)).issues ?? [];
const codeOf = async (p: Promise<unknown>) => {
  try {
    await p;
    return "ok";
  } catch (e) {
    return (e as CodedError).code ?? (e as Error).message;
  }
};

describe("C8 – tolerance kóty strukturovaně (výkres tolerance <kóta> …)", () => {
  it("zápisy: uložení, ±, úchylky, mezní rozměry, volný rozměr; nejasný zápis = chyba", () => {
    // popis díry nese toleranci textem: všechny druhy se musí vrátit zpět (i mezní rozměry „(20,1/19,95)“)
    for (const t of [{ kind: "fit", code: "H7" }, { kind: "sym", v: 0.01 }, { kind: "dev", upper: 0.1, lower: -0.05 }, { kind: "limits", max: 20.1, min: 19.95 }] as const) expect(parseDimTol(fmtDimTol(t))).toEqual(t);
    expect(parseDimTol("(50)")).toBeNull();
    expect(parseTolArg("H7", 20).tol).toEqual({ kind: "fit", code: "H7" });
    expect(parseTolArg("H7/g6", 20).tol).toEqual({ kind: "fit", code: "H7/g6" });
    expect(parseTolArg("±0,1", 20).tol).toEqual({ kind: "sym", v: 0.1 });
    expect(parseTolArg("úchylky +0,1 -0,05", 20).tol).toEqual({ kind: "dev", upper: 0.1, lower: -0.05 });
    expect(parseTolArg("úchylky 0 -0,05", 20).tol).toEqual({ kind: "dev", upper: 0, lower: -0.05 });
    expect(parseTolArg("mezní 20,1 19,95", 20).tol).toEqual({ kind: "limits", max: 20.1, min: 19.95 });
    expect(parseTolArg("ne", 20).tol).toBeNull();
    expect(() => parseTolArg("přesně", 20)).toThrow(/není tolerance kóty – zadejte uložení ISO 286/);
    expect(() => parseTolArg("H7", 600)).toThrow(/do 500 mm/);
  });
  it("H7 na díře příkazem: pole tolerance kóty (ne text), stav ukáže Ø20 H7; ±0,01 → ⚠ fit-nonstandard s H7 (R10)", async () => {
    let { doc } = await runText(`${BLOCK}\nvýkres tolerance a5 H7`);
    const d5 = anns(doc)[4] as Extract<DrawingAnnotation, { type: "callout" }> | Extract<DrawingAnnotation, { type: "dim" }>;
    // popis díry nese toleranci v poli tol (tvar uložení), kóta v poli tolerance
    expect(d5.type === "callout" ? d5.tol : d5.type === "dim" ? d5.tolerance : null).toEqual(d5.type === "callout" ? "H7" : { kind: "fit", code: "H7" });
    expect((await drawingStatus(doc, computeDrawing)).text).toMatch(/a5 Ø20H7 skrz/);
    expect((await issuesOf(doc)).filter((i) => i.code === "drawing.fit-nonstandard")).toEqual([]);
    ({ doc } = await runText(`${BLOCK}\nvýkres tolerance a5 ±0,01`));
    const fit = (await issuesOf(doc)).find((i) => i.code === "drawing.fit-nonstandard");
    expect(fit?.level).toBe("warn");
    expect(fit?.text).toMatch(/nejbližší (díra )?H7/);
  }, 120_000);
  it("nejbližší přednostní uložení: pásmo → stupeň IT, pak soustava jednotné díry / hřídele", () => {
    expect(nearestPreferredFit(40, { upper: 0.01, lower: -0.01 }, "hole")?.code).toBe("H7");
    expect(nearestPreferredFit(40, { upper: 0.01, lower: -0.01 }, "shaft")?.code).toBe("h6");
    expect(nearestPreferredFit(40, { upper: 0.039, lower: 0 }, "hole")?.code).toBe("H8");
    expect(nearestPreferredFit(40, { upper: -0.025, lower: -0.05 }, "shaft")?.code).toBe("f7");
  });
});

describe("R9a / C5 – hlavička tolerancí", () => {
  it("co chybí: délky a úhly, geometrie, drsnost, hrany; tabulka podle desetinných míst potřebuje úhly a geometrii", () => {
    expect(titleTolMissing({ tolerance: "ISO 2768-mK", roughness: "Ra 3,2", edges: "ISO 13715 -0,3" })).toEqual([]);
    expect(titleTolMissing({ tolerance: "ISO 2768-m", roughness: "Ra 3,2", edges: "ISO 13715 -0,3" })).toEqual(["geo"]);
    expect(titleTolMissing({ tolerance: "ISO 2768-m", geoTol: "ISO 22081", roughness: "Ra 3,2", edges: "x" })).toEqual([]);
    expect(titleTolMissing({ tolTable: ["±0,1", "±0,1", "±0,01", "±0,005"], roughness: "Ra 1,6", edges: "otupit" })).toEqual(["lin", "geo"]);
    expect(titleTolMissing({ tolTable: ["±0,1"], angleTol: "±0°30′", geoTol: "ISO 2768-2 K", roughness: "Ra 1,6", edges: "otupit" })).toEqual([]);
    expect(titleTolMissing({})).toEqual(["lin", "geo", "roughness", "edges"]);
  });
  it("nový list má výchozí hodnoty z Nastavení (ISO 2768-mK, Ra 3,2, ISO 13715) – agent exportuje; bez nich ✗ a export odmítnut, člověk ⚠", async () => {
    const { doc } = await runText(BLOCK);
    expect(doc.drawings![0].meta).toMatchObject({ tolerance: "ISO 2768-mK", roughness: "Ra 3,2", edges: "ISO 13715 -0,3" });
    expect(await codeOf(exportDrawing(doc, "svg", {}, computeDrawing))).toBe("ok");
    const { doc: bare } = await runText(`${BLOCK}\nvýkres nepředepsané ne\nvýkres razítko drsnost="" hrany=""\nvýkres značka drsnost Ra 1,6 pohled horní v 0 0`);
    const iss = (await issuesOf(bare)).find((i) => i.code === "drawing.title-tolerances-missing");
    expect(iss?.level).toBe("error");
    // C5: volná značka drsnosti obecnou drsnost v hlavičce nenahradí – nápověda řekne kam
    expect(iss?.text).toMatch(/obecná drsnost .*„Ra … \(√\)“/);
    expect(await codeOf(exportDrawing(bare, "svg", {}, computeDrawing))).toBe("drawing.title-tolerances-missing");
    const hu = await exportDrawing(human(bare), "svg", {}, computeDrawing);
    expect(hu.warnings?.some((w) => /hlavička bez .*obecná drsnost/.test(w))).toBe(true);
  }, 120_000);
});

describe("R11 – toleranční třída závitu", () => {
  it("díra zadaná 15 mm nad dílem: popis i kontrola listu uvádějí hloubku v materiálu, stejnou jako těleso", async () => {
    const { doc } = await runText(BLOCK.replace("v 20 20 15", "v 20 20 30"));
    const cyl = partGeom((await buildDoc(doc)).body as never).cyls.filter((c) => !c.ext && c.r > 20);
    expect(Math.max(...cyl.map((c) => Math.abs(c.t1 - c.t0)))).toBeCloseTo(5, 3);
    expect(anns(doc).some((x) => x.type === "callout" && x.lines[0] === "M60×2-6H ↧5")).toBe(true);
    expect((await issuesOf(doc)).filter((i) => i.level === "error")).toEqual([]);
  }, 120_000);
  it("třída: tvar vnitřní / vnější, v textu označení", () => {
    expect(isThreadClass("6H", true)).toBe(true);
    expect(isThreadClass("6g", false)).toBe(true);
    expect(isThreadClass("6g", true)).toBe(false);
    expect(threadClassError("6g", true)).toMatch(/vnitřní/);
    expect(classInText("M60×2-6H ↧20")).toBe("6H");
    expect(classInText("M60×2 ↧20")).toBeNull();
  });
  it("popis závitové díry nese třídu (M60×2-6H); popis bez třídy na listu agenta = ✗ a export odmítnut, člověk ⚠", async () => {
    const { doc } = await runText(BLOCK);
    const c = anns(doc).find((a) => a.type === "callout" && /^M60×2/.test(a.lines[0]));
    expect(c?.type === "callout" && c.lines[0]).toBe("M60×2-6H ↧20");
    // jiná třída příkazem; vnější třída na díře = chyba s nápovědou
    const id = `a${anns(doc).indexOf(c!) + 1}`;
    const { doc: d5 } = await runText(`${BLOCK}\nvýkres tolerance ${id} 5H`);
    expect(anns(d5).some((a) => a.type === "callout" && a.lines[0] === "M60×2-5H ↧20")).toBe(true);
    await expect(runText(`${BLOCK}\nvýkres tolerance ${id} 6g`)).rejects.toThrow(/vnitřní/);
    // ruční popis bez třídy (např. z dřívějška) – pravidlo z listu
    const s = doc.drawings![0];
    const noCls = { ...doc, drawings: [{ ...s, annotations: anns(doc).map((a) => (a === c && a.type === "callout" ? { ...a, auto: undefined, lines: ["M60×2 ↧20"] } : a)) }] } as CadDoc;
    const iss = (await issuesOf(noCls)).find((i) => i.code === "drawing.thread-class-missing");
    expect(iss?.level).toBe("error");
    expect(iss?.text).toMatch(/M60×2/);
    expect(() => tolGate(noCls.drawings![0], "List 1", [iss as never])).toThrow(/závit bez toleranční třídy/);
    const hu = (await issuesOf(human(noCls))).find((i) => i.code === "drawing.thread-class-missing");
    expect(hu?.level).toBe("warn");
  }, 120_000);
});

describe("R9b / R9c – volné kóty a funkční prvky", () => {
  it("tolerance jen textem kóty = drawing.dim-tol-unstructured; rozteč závitových děr bez tolerance = ℹ (odhad z geometrie, export nezastaví)", async () => {
    const { doc } = await runText(BLOCK);
    const s = doc.drawings![0];
    const iss = await issuesOf(doc);
    const fun = iss.find((i) => i.code === "drawing.dim-untoleranced-functional");
    expect(fun?.level).toBe("note");
    expect(iss.some((i) => i.level === "error")).toBe(false);
    // díry s uložením H7 ve vzoru = poloha jistě funkční → ⚠
    const PINS = "nový díl Deska\nkvádr 120 80 20 střed\ndíra 10 skrz v -40 0 20\npole 2 rozteč 80 směr X\nvýkres A3 pohledy přední,horní\nvýkres doplnit kóty\nvýkres tolerance Ø10 H7";
    const { doc: pin } = await runText(PINS);
    const pf = (await issuesOf(pin)).find((i) => i.code === "drawing.dim-untoleranced-functional");
    expect(pf?.level).toBe("warn");
    expect(pf?.text).toMatch(/Ø10/);
    const i0 = anns(doc).findIndex((a) => a.type === "dim" && a.kind !== "diameter");
    const textTol = { ...doc, drawings: [{ ...s, annotations: anns(doc).map((a, i) => (i === i0 && a.type === "dim" ? { ...a, auto: undefined, suffix: " ±0,1" } : a)) }] } as CadDoc;
    const un = (await issuesOf(textTol)).find((i) => i.code === "drawing.dim-tol-unstructured");
    expect(un?.level).toBe("error");
    // strukturovaná tolerance stejné kóty: bez nálezu
    const { doc: ok } = await runText(`${BLOCK}\nvýkres tolerance a${i0 + 1} ±0,1`);
    expect(anns(ok)[i0]).toMatchObject({ tolerance: { kind: "sym", v: 0.1 } });
    expect((await issuesOf(ok)).find((i) => i.code === "drawing.dim-tol-unstructured")).toBeUndefined();
  }, 120_000);
  it("pravidla neplatí na sestavu ani prázdný díl", () => {
    const res = { views: [], texts: [] } as never;
    expect(tolRuleIssues({ kind: "assembly", features: [] }, undefined, res, [], null, { agent: true })).toEqual([]);
  });
});

describe("GUI-B02 / K6 – závity do M100, vlastní průměr a stoupání, šroubovice", () => {
  it("katalog do M100, M60×2 jemný; vlastní průměr jen se stoupáním", () => {
    expect(THREAD_CATALOG_MAX).toBe(100);
    expect(threadByName("M60")).toMatchObject({ d: 60, pitch: 5.5 });
    expect(threadByName("M60×2")).toMatchObject({ d: 60, pitch: 2 });
    expect(threadByName("M100×6")).toMatchObject({ d: 100, pitch: 6 });
    expect(threadByName("M110×3")).toMatchObject({ name: "M110×3", d: 110, pitch: 3 });
    expect(threadByName("M110")).toBeUndefined();
    expect(threadByName(`M${CUSTOM_THREAD_MAX + 1}×3`)).toBeUndefined();
    const p = parseAgentText("válec 80 40\nzávit M60×2-6H délka 30 vnitřní");
    expect(p.errors).toEqual([]);
    expect((p.ops[1] as { feature: Feature }).feature).toMatchObject({ designation: "M60×2", cls: "6H", internal: true });
    expect(parseAgentText("válec 80 40\nzávit M60×2-6g délka 30 vnitřní").errors[0]?.message).toMatch(/vnitřní/);
  });
  it("kosmetický i modelovaný závit M60×2 mají stejnou kontrolu (neznámé označení odmítnou oba)", async () => {
    for (const mod of ["", " modelovat šroubovice"]) {
      const d = emptyDoc("Z");
      for (const op of parseAgentText(`válec 60 40\nzávit M60×2 délka 30 v 0 0 5${mod}`).ops) if (op.k === "feature") d.features.push(op.feature);
      const res = await buildDoc(d);
      expect(res.status.every((s) => s.ok), JSON.stringify(res.status)).toBe(true);
      const bad = { ...d, features: d.features.map((f) => (f.type === "thread" ? { ...f, designation: "M61" } : f)) } as CadDoc;
      const rb = await buildDoc(bad);
      expect(rb.status.find((s) => s.id === bad.features[1].id)?.ok, mod).toBe(false);
    }
  }, 120_000);
  it("Tažení po šroubovici: vnitřní M60×2 s poloměrem 29 a koncem v čele trubky skutečně řeže (dřív beze změny)", async () => {
    const d = emptyDoc("Trubka");
    for (const op of parseAgentText("trubka 80 58 39\nprvek surf.helixSweep profile=thread60 radius=29 depth=1 pitch=2 turns=19.5 side=internal mode=cut").ops) if (op.k === "feature") d.features.push(op.feature);
    const before = await buildDoc({ ...d, features: d.features.slice(0, 1) });
    const res = await buildDoc(d);
    expect(res.status.every((s) => s.ok), JSON.stringify(res.status)).toBe(true);
    expect(res.metrics!.volume).toBeLessThan(before.metrics!.volume - 1000);
  }, 300_000);
});
