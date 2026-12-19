/**
 * Vlna 25, kolo 17, stopa shdx – regrese nálezů S17-03, -09, -10, -11, -12, -13 a nápovědy sheet.unfold.
 * Jen syntetická neutrální geometrie (deska s otvory z bloku, plech z obdélníku, deska se stojinou, deska s čepem).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { memoryFileSource, type EngineHost, type MemoryFiles } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { CODE_ADVICE } from "../engine/code-advice";
import { parseDXF } from "../formats/dxf";
import { MATERIALS } from "@/lib/mesh-metrics";
import { realHost } from "../w22/real-host";
import { apply, insertAffine, transformEntity } from "./dxf-insert";
import { sheetAllEdges } from "./sheet-all";
import { featureOpenPoints } from "./feature-open";
import type { CadDoc } from "../types";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);
afterAll(() => setLang("cs"));

const run = async (text: string, inputs: Record<string, Uint8Array> = {}) => {
  const ws = new MemoryWorkspace();
  const h = { ...host(), inputs: memoryFileSource(inputs) };
  const r = finalizeReport(await runReport(ws, text, h), { full: true });
  return { r, full: r.full ?? "", out: [...(h.files as MemoryFiles).files.values()] };
};

/* ───────── syntetické DXF: obrys 100 × 60, blok „H“ = kružnice r 4, tři vložení (prosté, ×2 + otočení, pole 2 × 1) ───────── */
const pairs = (...kv: (string | number)[]) => kv.map(String).join("\n");
const dxfWithBlocks = () =>
  [
    pairs(0, "SECTION", 2, "HEADER", 9, "$INSUNITS", 70, 4, 0, "ENDSEC"),
    pairs(0, "SECTION", 2, "BLOCKS", 0, "BLOCK", 8, 0, 2, "H", 70, 0, 10, 0, 20, 0, 30, 0, 3, "H", 0, "CIRCLE", 8, 0, 10, 0, 20, 0, 30, 0, 40, 4, 0, "ENDBLK", 0, "ENDSEC"),
    pairs(0, "SECTION", 2, "ENTITIES"),
    pairs(0, "LWPOLYLINE", 8, 0, 90, 4, 70, 1, 10, 0, 20, 0, 10, 100, 20, 0, 10, 100, 20, 60, 10, 0, 20, 60),
    pairs(0, "INSERT", 8, 0, 2, "H", 10, 15, 20, 15, 30, 0),
    pairs(0, "INSERT", 8, 0, 2, "H", 10, 40, 20, 30, 30, 0, 41, 2, 42, 2, 50, 30),
    pairs(0, "INSERT", 8, 0, 2, "H", 10, 70, 20, 45, 30, 0, 70, 2, 71, 1, 44, 15, 45, 0),
    pairs(0, "ENDSEC", 0, "EOF"),
  ].join("\n");

describe("S17-03: DXF INSERT (bloky) se rozloží jako ve 2D importu", () => {
  it("unit: vložení s měřítkem, otočením a polem = transformované kružnice, žádné přeskočené INSERT", () => {
    const r = parseDXF(dxfWithBlocks());
    expect(r.skipped.INSERT).toBeUndefined();
    const circles = r.entities.filter((e) => e.type === "circle") as { cx: number; cy: number; r: number }[];
    expect(circles.map((c) => [Math.round(c.cx), Math.round(c.cy), Math.round(c.r)]).sort((a, b) => a[0] - b[0])).toEqual([
      [15, 15, 4],
      [40, 30, 8],
      [70, 45, 4],
      [85, 45, 4],
    ]);
  });
  it("unit: afinní pomůcky – otočení o 90° kolem bodu vložení, nerovnoměrné měřítko kružnice → křivka", () => {
    const m = insertAffine({ base: [0, 0], ins: [10, 0], sx: 1, sy: 1, rotDeg: 90 });
    const p = apply(m, [5, 0]);
    expect(p[0]).toBeCloseTo(10, 9);
    expect(p[1]).toBeCloseTo(5, 9);
    const e = transformEntity({ id: "c", type: "circle", cx: 0, cy: 0, r: 2 }, insertAffine({ base: [0, 0], ins: [0, 0], sx: 2, sy: 1, rotDeg: 0 }));
    expect(e.type).not.toBe("circle");
  });
  it("skica import: těleso nese otvory z bloků (objem bez 4 otvorů je o π·(16+64+16+16)·10 větší)", { timeout: 300_000 }, async () => {
    const { full } = await run('nový díl "D"\nskica XY: bod 0 0\nskica import "b.dxf"\nvysunout 10\nměřit těleso', { "b.dxf": new TextEncoder().encode(dxfWithBlocks()) });
    expect(full).not.toMatch(/přeskočeno:[^\n]*INSERT/);
    const v = Number(/V=([\d.]+)cm3/.exec(full)?.[1]);
    const expected = (100 * 60 * 10 - Math.PI * (16 + 64 + 16 + 16) * 10) / 1000;
    expect(v).toBeCloseTo(expected, 1);
  });
});

describe("S17-09: sheet.flange bez hran / edges=all", () => {
  it("unit: all / vše / alle → prázdný seznam (výchozí hrany), jiné klíče beze změny", () => {
    expect(sheetAllEdges("sheet.flange", "edges", "all")).toEqual([]);
    expect(sheetAllEdges("sheet.hem", "edges", "vše")).toEqual([]);
    expect(sheetAllEdges("sheet.flange", "edges", "alle")).toEqual([]);
    expect(sheetAllEdges("sheet.flange", "length", "all")).toBe("all");
  });
  it("bez edges: ✓, výchozí 4 rovné hrany horní plochy zapsané do dat, rozumná obálka; all = totéž", { timeout: 300_000 }, async () => {
    for (const extra of ["", " edges=all"]) {
      const { r, full } = await run(`nový díl "U"\nskica XY: obdélník 120 80\nprvek sheet.base sketchId=$last t=2 r=2\nprvek sheet.flange${extra} length=25 angle=90\nstav`);
      expect(full).not.toMatch(/^✗/m);
      expect(full).toMatch(/hrany nezadány – výchozí rovné hrany obrysu horní plochy plechu: E\d+, E\d+, E\d+, E\d+/);
      expect(full).toMatch(/bbox=128x88x29/);
      expect(r.protocol.split("\n")[0]).toMatch(/^MNCAD\/1 OK /);
    }
  });
  it("hrana tloušťky plechu = ✗ s vysvětlením (dřív nesmyslný tvar „platný“); horní + spodní strana téže hrany = ✗", { timeout: 600_000 }, async () => {
    const base = 'nový díl "U"\nskica XY: obdélník 120 80\nprvek sheet.base sketchId=$last t=2 r=2\n';
    const bad: number[] = [];
    for (let i = 1; i <= 12; i++) {
      const { full } = await run(`${base}prvek sheet.flange edges=E${i} length=25 angle=90`);
      if (/není rovná hrana obrysu plechu \(je to tloušťková hrana/.test(full)) bad.push(i);
      else expect(full).toMatch(/Ohyb z hrany \(ext\) · těleso platné/);
    }
    expect(bad).toHaveLength(4); // 4 svislé hrany tloušťky desky
    const { full } = await run(`${base}prvek sheet.flange edges=all length=25 angle=90\nstav`);
    const top = /horní plochy plechu: (E\d+)/.exec(full)![1];
    const others = Array.from({ length: 12 }, (_, k) => `E${k + 1}`).filter((e) => e !== top && !bad.includes(Number(e.slice(1))));
    let twin = false;
    for (const e of others) {
      const r2 = await run(`${base}prvek sheet.flange edges=${top},${e} length=25 angle=90`);
      if (/jsou horní a spodní strana téže hrany obrysu/.test(r2.full)) twin = true;
    }
    expect(twin).toBe(true);
  });
});

describe("S17-10: rozvin DXF / SVG, tabulka ohybů a tabulka svarů v CLI", () => {
  it("akce sheet.dxf + sheet.svg zapíší soubor, tabulka ohybů vypíše ohyby, svar tabulka vypíše tabulku a CSV", { timeout: 300_000 }, async () => {
    const { full, out } = await run('nový díl "U"\nskica XY: obdélník 120 80\nprvek sheet.base sketchId=$last t=2 r=2\nprvek sheet.flange length=25 angle=90\nakce sheet.dxf\nakce sheet.svg\nakce tabulka ohybů\nnový díl "K"\nkvádr 200 100 10\nkvádr 20 10 80 v 0 45 10 nové těleso "Stojina"\nsvar koutový a5 hrany spodní\nsvar tabulka');
    expect(full).toMatch(/✓ [^\n]*rozvin DXF: U_rozvin\.dxf – 4 ohybů/);
    const names = out.map((f) => f.file.name);
    expect(names).toEqual(expect.arrayContaining(["U_rozvin.dxf", "U_rozvin.svg", "K_tabulka_svaru.csv"]));
    const dxf = new TextDecoder().decode(out.find((f) => f.file.name === "U_rozvin.dxf")!.data);
    expect(dxf).toMatch(/SECTION/);
    expect(full).toMatch(/Poz\. \| Prvek \| Typ/);
    expect(full).not.toMatch(/host\.app-only/);
  });
});

describe("S17-11: oboustranný koutový svar na lícujících koncích nevisí ve vzduchu", () => {
  it("čela stojiny lícující s deskou: svar jen na podepřených hranách (400 mm), ⚠ weld.unsupported, výkres PRACOVNÍ", { timeout: 300_000 }, async () => {
    const { full } = await run('nový díl "Konzola"\nkvádr 200 100 10\nkvádr 200 10 80 v 0 45 10 nové těleso "Stojina"\nsvar koutový a5 hrany spodní oboustranně\nstav\nvýkres A3 měřítko 1:2 pohledy přední,levý\nvýkres dokótovat\nvýkres export pdf');
    expect(full).toMatch(/⚠ [^\n]*weld\.unsupported[^\n]*svar vynechán na 2 z 4 hran/);
    expect(full).toMatch(/délka 400 mm|400 mm/);
    expect(full).not.toMatch(/drawing\.output-ready/);
    expect(full).toMatch(/drawing\.output-working[^\n]*svar vynechán/);
    expect(CODE_ADVICE["weld.unsupported"]).toBeTruthy();
    expect(CODE_ADVICE["weld.overhang"]).toBeTruthy();
  });
  it("unit: otevřený bod jen z ⚠ svaru bez opory, ostatní ⚠ prvků stav výstupu nemění", () => {
    const doc = { kind: "part", features: [{ id: "a", name: "Svar" }, { id: "b", name: "Závit" }] } as unknown as CadDoc;
    const pts = featureOpenPoints(doc, [
      { id: "a", ok: true, warning: "svar vynechán", warnCode: "weld.unsupported" },
      { id: "b", ok: true, warning: "špička tečná", warnCode: "thread.tip-tangent" },
    ]);
    expect(pts).toEqual(["prvek „Svar“: svar vynechán"]);
  });
});

describe("S17-12: kusovník a materiál v jazyce rozhraní", () => {
  it("en: MATERIALS label = Steel, de = Stahl; zpět cs = Ocel", () => {
    setLang("en");
    expect(MATERIALS[0].label).toBe("Steel");
    setLang("de");
    expect(MATERIALS[0].label).toBe("Stahl");
    setLang("cs");
    expect(MATERIALS[0].label).toBe("Ocel");
  });
  it("en: hlavička kusovníku na listu sestavy = Qty (ne Ks), třída materiálu „Steel“", { timeout: 300_000 }, async () => {
    setLang("en");
    try {
      const { full, out } = await run('new part "Plate"\nbox 100 60 12\nmaterial 1.0503\ndrawing A4 scale 1:1 views front,top\nnew part "Pin"\ncylinder 20 30\nmaterial 1.0503\ndrawing A4 scale 1:1 views front,top\nnew assembly "Tool"\ninsert "Plate" at 0 0 0 fixed as "D1"\ninsert "Pin" at 25 30 12 as "K1"\ndrawing A3 scale 1:2 views front,top\ndrawing bom yes\ndrawing export pdf');
      expect(full).toMatch(/class “Steel”/);
      expect(full).not.toMatch(/class “Ocel”/);
      const pdf = out.find((f) => /\.pdf$/i.test(f.file.name));
      expect(pdf).toBeTruthy();
      const { readPdfPages } = await import("../drawing-readback");
      const texts = (await readPdfPages(pdf!.data)).flatMap((p) => p.texts.map((t) => t.s));
      expect(texts).toContain("Qty");
      expect(texts).not.toContain("Ks");
    } finally {
      setLang("cs");
    }
  });
});

describe("S17-13: pohyb graf poloha v kinematické studii", () => {
  it("graf polohy komponent má hodnoty (dřív ✗ „jen dynamická studie“)", { timeout: 300_000 }, async () => {
    const { full } = await run('nový díl "Deska"\nkvádr 100 60 12\ndíra 21 skrz v 25 30\nnový díl "Čep"\nválec 20 30\nnová sestava "Pohyb"\nvložit "Deska" v 0 0 0 ukotvit jako "D1"\nvložit "Čep" v 25 30 20 jako "K48"\nsestava vazba souosost "K48" Ø20 "D1" Ø21\nsestava vazba vzdálenost "K48" -Z "D1" horní hodnota 20\npohyb motor lineární vazba 2 20..-20 krok 5\npohyb spustit\npohyb graf\npohyb graf poloha');
    expect(full).not.toMatch(/^✗/m);
    expect(full).toMatch(/Grafy studie: poloha/);
    expect(full).toMatch(/Graf „Poloha komponent“ \[mm\] – 9 hodnot/);
    expect(full).toMatch(/„Čep“ Z: min -8 [^\n]*max 32/);
  });
});

describe("nápověda sheet.unfold / sheet.flange", () => {
  it("sheet.unfold bez parametrů neodkazuje na neexistující data; edges má výchozí „—“ s vysvětlením", { timeout: 120_000 }, async () => {
    const { full } = await run("prvek nápověda sheet.unfold\nprvek nápověda sheet.flange");
    expect(full).not.toMatch(/klíče podle výchozích dat výše/);
    expect(full).toMatch(/bez parametrů – stačí „prvek sheet\.unfold“/);
    expect(full).toMatch(/edges [^\n]*výchozí — \(rovné hrany obrysu plechu; prázdné nebo all/);
  });
});
