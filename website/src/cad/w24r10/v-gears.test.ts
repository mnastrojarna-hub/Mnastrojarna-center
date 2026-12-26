/**
 * Vlna 24, kolo 10, stopa v – VER6-PATNI-KRUZNICE: u ozubeného kola se kótuje jen hlavová Ø dₐ (a u kol s nábojem Ø náboje),
 * patní kružnici nese tabulka ozubení. Chytré kóty (rotační díl – turnedDims) dřív kótovaly i patní válec (m3 z30: Ø82,5;
 * m3 z15 polotovar + zuby: Ø37,5). Teď patní válec vynechají podle téhož pásma zubů jako kontrola kót R8 (dim-brep
 * featureNames().teeth). R8 patní kružnici nevyžaduje a ruční kóta patní kružnice není chyba (ani ⚠). Neutrální díly a názvy.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { formatConsole } from "../engine/protocol";
import { realHost } from "../w22/real-host";
import { dimDuplicates, mergeSmart, sheetMeta, sheetOptions, type SmartResult } from "../drawing-agent";
import { sheetDimCheck } from "../drawing-dimcheck";
import { withAnnotations, type DrawingResult } from "../drawing";
import { sheetOverlaps } from "../drawing-overlaps";
import { drawExtras } from "../engine/asm-status";
import type { CadDoc, DrawingAnnotation, Vec2 } from "../types";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

type Sheet = { doc: CadDoc; res: SmartResult; anns: DrawingAnnotation[]; txt: string; levels: string[]; codes: string[] };

async function sheetOf(lines: string[]): Promise<Sheet> {
  const h = host();
  const ws = new MemoryWorkspace();
  const r = await runScript(ws, lines.join("\n"), h);
  const doc = ws.present();
  const idx = doc.drawings!.length - 1;
  const s = doc.drawings![idx];
  const o = sheetOptions(s);
  const ex = await drawExtras(ws, h.kernel as never, doc);
  const res = (await h.kernel.drawing(doc, sheetMeta(doc, s, idx, ex), o)) as SmartResult;
  let anns = s.annotations;
  if (o.dimensions === "smart" && res.smart) anns = mergeSmart(anns, o, res.smart)?.annotations ?? anns;
  return { doc, res, anns, txt: formatConsole(r), levels: r.entries.map((e) => e.level ?? ""), codes: r.entries.map((e) => e.code ?? "") };
}
/** průměry na listu (Ø délkovou kótou napříč osou i kótou kružnice), mm */
const diameters = (anns: readonly DrawingAnnotation[]): number[] =>
  anns.flatMap((a) => {
    if (a.type !== "dim") return [];
    if (a.kind === "diameter") return [Math.round(2 * a.r * 1000) / 1000];
    if ((a.kind === "horizontal" || a.kind === "vertical") && /Ø/.test(a.prefix ?? "")) {
      const p = a as unknown as { a: Vec2; b: Vec2 };
      return [Math.round((a.kind === "horizontal" ? Math.abs(p.b[0] - p.a[0]) : Math.abs(p.b[1] - p.a[1])) * 1000) / 1000];
    }
    return [];
  });
/** položky kontroly kót R8 s hodnotou (popisky) */
const r8Labels = (x: Sheet) => {
  const s = x.doc.drawings![x.doc.drawings!.length - 1];
  const dc = sheetDimCheck(x.doc, x.res as DrawingResult, x.anns, sheetOptions(s))!;
  return dc.items.map((q) => q.label);
};
const COMPLETE = /Úplnost kót po dokótování: velikosti (\d+)\/\1 · polohy (\d+)\/\2/;

const HUB = ['nový díl "Kolo N1"', "kolo čelní m 3 z 30 b 25 díra 30 pero náboj 60 20", "kolo tabulka", "výkres A3"];
const TWO = ['nový díl "Kolo N2"', 'kolo čelní m 3 z 15 b 12 polotovar název "Polotovar N"', 'kolo čelní m 3 z 15 b 12 zuby název "Zuby N"', "výkres A3 na šířku pohledy přední,horní měřítko 1:1"];

describe("VER6-PATNI-KRUZNICE – patní kružnice ozubení se nekótuje", () => {
  it("m3 z30 s nábojem: Chytré kóty Ø96 (dₐ) a Ø60 (náboj), bez Ø82,5 (patní); dokótovat ji nepřidá, R8 ji nevyžaduje", async () => {
    const pre = await sheetOf(HUB);
    expect(diameters(pre.anns)).not.toContain(82.5);
    expect(diameters(pre.anns)).toEqual(expect.arrayContaining([96, 60]));
    const x = await sheetOf([...HUB, "výkres dokótovat", "výkres kontrola úplnosti", "výkres stav"]);
    expect(diameters(x.anns)).not.toContain(82.5);
    expect(diameters(x.anns).filter((d) => d === 96)).toHaveLength(1);
    expect(x.txt).toMatch(COMPLETE);
    expect(r8Labels(x).join(" | ")).not.toMatch(/82,5/);
    expect(dimDuplicates(x.res.views, x.anns)).toEqual([]);
    expect(sheetOverlaps(withAnnotations(x.res, x.anns)).total).toBe(0);
  }, 300_000);

  it("m3 z15 polotovar + zuby: Ø51 (dₐ), bez Ø37,5 (patní)", async () => {
    const x = await sheetOf([...TWO, "výkres dokótovat"]);
    expect(diameters(x.anns)).not.toContain(37.5);
    expect(diameters(x.anns)).toContain(51);
    expect(x.txt).toMatch(COMPLETE);
  }, 300_000);

  it("ruční kóta patní kružnice není chyba: bez ✗ / ⚠, R8 dál úplné, bez duplicity", async () => {
    const x = await sheetOf([...HUB, "výkres dokótovat", "výkres tolerance Ø30 H7", "výkres tolerance 8 JS9", "výkres kóta průměr pohled horní střed 0 0 r 41,25 úhel 30", "výkres kontrola kót", "výkres stav"]);
    expect(diameters(x.anns)).toContain(82.5);
    expect(x.txt).toMatch(/kóta Ø82,5 \(horní, průměr\)/);
    expect(x.levels.filter((l) => l === "error" || l === "warn")).toEqual([]);
    expect(x.txt).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    expect(x.txt).toMatch(/Duplicity: žádné/);
  }, 300_000);

  it("anglicky a německy totéž (Chytré kóty nezávisí na jazyku)", async () => {
    for (const lang of ["en", "de"] as const) {
      setLang(lang);
      try {
        const x = await sheetOf([...HUB, "výkres dokótovat"]);
        expect(diameters(x.anns)).not.toContain(82.5);
        expect(diameters(x.anns)).toContain(96);
      } finally {
        setLang("cs");
      }
    }
  }, 300_000);
});
