/**
 * Vlna 24, kolo 4, stopa nq – Q-U04: tvary plechu (žaluzie) šly umístit jen bodem XYZ, každý bod ručně, klik dával 40,10 / 10,04.
 * Přesný scénář reportu (neutrálně): kryt, tři žaluzie v řadě. Nově: referenční bod klikem (roh, střed hrany – QA3-U37) +
 * odsazení + opakování „počet kusů / rozteč v řadě“ (a řady). Tři žaluzie od rohu s roztečí 30 = tytéž tři žaluzie jako tři
 * přesně zadané body; rozvin má stopy na stejných místech; nulová rozteč a necelý počet = chyba, ne tichá oprava.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildShape } from "../build";
import { newExtFeature } from "../defaults";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import "../ext/index";
import { getExt } from "../ext/registry";
import { flatLayout } from "../ext/sheetmetal-flat";
import { repeatPoints } from "../ext/sheetmetal-form-geom";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

/** kryt 160 × 80 × 1,5 (z ∈ [0; 1,5]) se žaluziemi */
function cover(louvre: Record<string, unknown>): CadDoc {
  const d = emptyDoc("Kryt");
  d.features.push({ id: "s1", name: "Obrys", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "e1", type: "rect", cx: 0, cy: 0, w: 160, h: 80, r: 0, angle: 0 }] } as Feature);
  const base = newExtFeature(d, "sheet.base", {});
  if (base.type === "ext") base.data = { ...base.data, sketchId: "s1", t: 1.5, r: 1.5, k: 0.4 };
  d.features.push(base);
  const f = newExtFeature(d, "sheet.louvre", {});
  if (f.type === "ext") f.data = { ...f.data, face: [], length: 40, width: 8, height: 3, rotation: 90, ...louvre };
  d.features.push(f);
  return d;
}
const box = (s: r.Shape3D) => s.boundingBox.bounds.flat().map((v) => Math.round(v * 1000) / 1000);

describe("Q-U04 – tvary plechu v řadě s roztečí a od reference", () => {
  it("rozteč po osách plochy (jako odsazení od referenčního bodu); nulová rozteč a necelý počet = chyba", () => {
    expect(repeatPoints([[-50, 0, 1.5]], [0, 0, 1.5], [0, 0, 1], { count: 3, pitch: 30 })).toEqual([[-50, 0, 1.5], [-20, 0, 1.5], [10, 0, 1.5]]);
    expect(repeatPoints([[0, 0, 0]], [0, 0, 0], [0, 0, 1], { count: 2, pitch: 10, count2: 2, pitch2: -5 })).toEqual([[0, 0, 0], [10, 0, 0], [0, -5, 0], [10, -5, 0]]);
    // plocha kolmá na Y: osy X a Z
    expect(repeatPoints([[0, 10, 0]], [0, 10, 0], [0, 1, 0], { count: 2, pitch: 7 })).toEqual([[0, 10, 0], [7, 10, 0]]);
    expect(repeatPoints([[1, 2, 3]], [0, 0, 3], [0, 0, 1], {})).toEqual([[1, 2, 3]]);
    expect(() => repeatPoints([[0, 0, 0]], [0, 0, 0], [0, 0, 1], { count: 3, pitch: 0 })).toThrow(/rozteč je 0/);
    expect(() => repeatPoints([[0, 0, 0]], [0, 0, 0], [0, 0, 1], { count: 2.5, pitch: 10 })).toThrow(/celé číslo/);
    // formulář nabízí počet a rozteč u všech bodových tvarů (ne u žebra po dráze)
    expect(getExt("sheet.louvre")!.params!.map((p) => p.key)).toEqual(expect.arrayContaining(["atRef", "atDx", "atDy", "count", "pitch", "count2", "pitch2"]));
    expect(getExt("sheet.bead")!.params!.map((p) => p.key)).not.toContain("count");
  });

  it("repro: kryt, tři žaluzie v řadě – od rohu (+30; 0) s roztečí 30 = tři přesně zadané body; rozvin stejný", { timeout: 240_000 }, async () => {
    const byPoints = cover({ points: [[-50, 0], [-20, 0], [10, 0]] });
    const byRepeat = cover({ points: [], atRef: { kind: "xyz", p: [-80, 0, 1.5] }, atDx: 30, atDy: 0, count: 3, pitch: 30 });
    const one = cover({ points: [[-50, 0]] });
    const a = await buildShape(byPoints);
    const b = await buildShape(byRepeat);
    const c = await buildShape(one);
    for (const x of [a, b, c]) expect(x.status.every((s) => s.ok), JSON.stringify(x.status.filter((s) => !s.ok))).toBe(true);
    const v0 = 160 * 80 * 1.5;
    const d1 = r.measureVolume(c.body!) - v0;
    expect(Math.abs(d1)).toBeGreaterThan(1e-3); // žaluzie mění těleso
    expect(r.measureVolume(b.body!)).toBeCloseTo(r.measureVolume(a.body!), 3);
    expect(r.measureVolume(b.body!) - v0).toBeCloseTo(3 * d1, 2);
    expect(box(b.body!)).toEqual(box(a.body!));
    const la = await flatLayout(byPoints, () => null);
    const lb = await flatLayout(byRepeat, () => null);
    expect(lb.forms.map((x) => x.centers)).toEqual(la.forms.map((x) => x.centers));
    expect(lb.forms[0].centers.length).toBe(3);
  });

  it("rozteč menší než stopa = překryv nástrojů hlášený s radou, ne tichý výsledek", { timeout: 120_000 }, async () => {
    const res = await buildShape(cover({ points: [[-50, 0]], count: 3, pitch: 4 }));
    expect(res.status.some((s) => !s.ok && /se překrývají – zvětšete rozteč/.test(s.error ?? ""))).toBe(true);
  });
});

describe("Q-U04 – text: opakovat N rozteč P [řady M rozteč Q] (CS / EN / DE)", () => {
  it("rozbor do count / pitch / count2 / pitch2, stav s počtem kusů; necelý počet = chyba", async () => {
    const { parseSheetLine, sheetSummary } = await import("../agent-sheet");
    const { setLang } = await import("../i18n");
    setLang("cs");
    const data = (line: string) => {
      const op = parseSheetLine(line, 1, (l) => l);
      expect(op).not.toBeNull();
      return (op!.feature as Extract<Feature, { type: "ext" }>).data as Record<string, unknown>;
    };
    expect(data("plech žaluzie 40 8 3 v 30 0 opakovat 3 rozteč 30 natočení 90")).toMatchObject({ points: [[30, 0]], count: 3, pitch: 30, rotation: 90 });
    expect(data("plech žaluzie 40 8 3 v 30 0 opakovat 3 rozteč 30 řady 2 rozteč -20")).toMatchObject({ count: 3, pitch: 30, count2: 2, pitch2: -20 });
    expect(data("sheet louvre 40 8 3 at 30 0 repeat 4 pitch 25 rows 2 pitch 15")).toMatchObject({ count: 4, pitch: 25, count2: 2, pitch2: 15 });
    expect(data("blech kieme 40 8 3 bei 30 0 wiederholen 2 teilung 50 reihen 3 teilung 12,5")).toMatchObject({ count: 2, pitch: 50, count2: 3, pitch2: 12.5 });
    expect(data("plech prolis 10 2 v 20 20 opakovat 5 rozteč 15")).toMatchObject({ count: 5, pitch: 15 });
    expect(() => parseSheetLine("plech žaluzie 40 8 3 v 30 0 opakovat 2,5 rozteč 30", 1, (l) => l)).toThrow(/celé číslo 1 až 200 \(zadáno 2,5\)/);
    expect(() => parseSheetLine("plech žaluzie 40 8 3 v 30 0 opakovat rozteč 30", 1, (l) => l)).toThrow(/za „opakovat“ chybí číslo/);
    const f = parseSheetLine("plech žaluzie 40 8 3 v 30 0 opakovat 3 rozteč 30 řady 2 rozteč 20", 1, (l) => l)!.feature;
    expect(sheetSummary(f)).toMatch(/opakovat 3 × rozteč 30 · řady 2 × rozteč 20 = 6 ks/);
  });
});

describe("R14 – opakování tvaru plechu v návodu pro AI a v nápovědě CLI", () => {
  it("opakovat N rozteč P v návodu i v AGENT_COMMANDS (cs / en / de)", async () => {
    const { AGENT_GUIDE } = await import("../agent-guide");
    const { AGENT_COMMANDS } = await import("../agent");
    const help = AGENT_COMMANDS.map((c) => `${c.cmd} ${c.en} ${c.de}`).join("\n");
    expect(AGENT_GUIDE).toContain("opakovat 3 rozteč 30 [řady 2 rozteč 20]");
    expect(AGENT_GUIDE).toContain("count=3 pitch=30 count2=2 pitch2=20");
    for (const t of ["[opakovat N rozteč P [řady M rozteč Q]]", "[repeat N pitch P [rows M pitch Q]]", "[wiederholen N teilung P [reihen M teilung Q]]"]) expect(help, t).toContain(t);
  });
});
