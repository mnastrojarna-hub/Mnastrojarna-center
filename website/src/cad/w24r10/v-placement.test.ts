/**
 * Vlna 24, kolo 10, stopa v – umístění textů kót = kontrola listu (jedna logika). Neutrální díly a názvy:
 *  - VER6-PROLIS-TEXT: plech s jedním prolisem – `výkres dokótovat` položil text tloušťky „1,5“ přes obrys pohledu
 *    (text × geometrie, výstup PRACOVNÍ). Krátká kóta (1,5 ve 2:1 = 3 mm, text 6 mm) nemá polohu s textem mezi vynášecími
 *    čarami bez překryvu: v řadě mimo obrys ji kříží vynášecí čáry sousedních kót (text × kóta), uvnitř přetíná obě měřené
 *    hrany. Rozmístění teď zkusí i hodnotu za šipkou na prodloužené kótovací čáře (ISO 129-1, `jog`).
 *  - VER6-DRAZKA-OSA: válec s drážkou, jejíž střed leží vně válce – osa (kříž středu oblouku) vyčnívá z obrysu a celkovou
 *    výšku „40“ Chytrých kót přetínala (text × osa). Rozmístění Chytrých kót (DimLayout) bere osy listu jako překážku textu
 *    stejně jako kontrola listu (sheetOverlaps).
 * Kontrola je z geometrie listu (sheetOverlaps nad výsledkem jádra s poznámkami), ne z textu hlášení.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { formatConsole } from "../engine/protocol";
import { realHost } from "../w22/real-host";
import { mergeSmart, sheetMeta, sheetOptions, type SmartResult } from "../drawing-agent";
import { annotationGeometry, annToSheet, textBox, withAnnotations, type DrawingResult, type PlacedView } from "../drawing";
import { sheetOverlaps } from "../drawing-overlaps";
import { DimLayout } from "../drawing-dims-layout";
import { drawExtras } from "../engine/asm-status";
import type { CadDoc, DrawingAnnotation, Vec2 } from "../types";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

type Sheet = { doc: CadDoc; res: DrawingResult; anns: DrawingAnnotation[]; txt: string };
type Dim = Extract<DrawingAnnotation, { type: "dim" }>;

/** skript → poslední list: výsledek jádra (jako výkres stav / export) a poznámky se sloučenými Chytrými kótami */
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
  return { doc, res, anns, txt: formatConsole(r) };
}
const overlaps = (x: Sheet) => sheetOverlaps(withAnnotations(x.res, x.anns));
const linDims = (x: Sheet) => x.anns.filter((a): a is Dim & { a: Vec2; b: Vec2; jog?: number } => a.type === "dim" && (a.kind === "vertical" || a.kind === "horizontal"));
const span = (a: Dim & { a: Vec2; b: Vec2 }) => (a.kind === "vertical" ? Math.abs(a.b[1] - a.a[1]) : Math.abs(a.b[0] - a.a[0]));
const COMPLETE = /Úplnost kót po dokótování: velikosti (\d+)\/\1 · polohy (\d+)\/\2/;

const PLECH = ['nový díl "Plech P1"', "skica XY: obdélník 100 70", "prvek sheet.base sketchId=$last t=1,5 r=1", "plech prolis 16 3 v 10 5", "výkres A3 na šířku pohledy přední,horní"];
const groove = (d: number) => ['nový díl "Kotouč D1"', "válec 60 40", `skica XZ: kružnice ${d} v 31 20`, "rotovat odebrat", "výkres A3 na šířku pohledy přední,horní"];

describe("VER6-PROLIS-TEXT – krátká kóta tloušťky plechu bez překryvu", () => {
  it("plech s prolisem: dokótovat → 0 překryvů, „1,5“ hodnotou za šipkou, úplnost drží", async () => {
    const x = await sheetOf([...PLECH, "výkres dokótovat", "výkres kontrola úplnosti", "výkres stav"]);
    expect(overlaps(x).hits).toEqual([]);
    expect(x.txt).toMatch(COMPLETE);
    expect(x.txt).toMatch(/Překryvy na listu: 0/);
    // tloušťka 1,5 ve 2:1 = 3 mm, text ~6 mm: hodnota za šipkou (jog), přesun ohlášen
    const t = linDims(x).find((a) => Math.abs(span(a) - 1.5) < 1e-6);
    expect(t).toBeTruthy();
    expect(Math.abs(t!.jog ?? 0)).toBeGreaterThan(3);
    expect(x.txt).toMatch(/rozmístěno bez překryvů: .*a\d+ 1,5/);
    // hodnota kóty se nezměnila (táž měřená místa – jen poloha textu)
    const tx = withAnnotations(x.res, x.anns).texts.find((q) => q.u === `dim:${t!.id}`);
    expect(tx?.s).toBe("1,5");
  }, 300_000);

  it("kresba kóty s `jog`: text za šipkou, kótovací čára prodloužená pod text; bez `jog` beze změny", async () => {
    const x = await sheetOf(PLECH);
    const front = x.res.views.find((v) => v.key === "front")!;
    // svislá kóta 0 … −1,5 (tloušťka) vpravo od pohledu
    const base: Dim = { id: "j1", view: "front", type: "dim", kind: "vertical", a: [50, 0], b: [50, -1.5], offset: 12 };
    const g0 = annotationGeometry(x.res, [base]);
    const g1 = annotationGeometry(x.res, [{ ...base, jog: 8 } as Dim]);
    const A = annToSheet(x.res.views, "front", base.a);
    const B = annToSheet(x.res.views, "front", base.b);
    // bez jog: text uprostřed mezi vynášecími čarami (dřívější kresba)
    expect(g0.texts[0].y).toBeCloseTo((A[1] + B[1]) / 2, 6);
    // jog 8 ve směru a → b (nahoru na listu): střed textu o 8 mm dál, celý text za koncem b
    expect(g1.texts[0].y).toBeCloseTo((A[1] + B[1]) / 2 - 8, 6);
    const tb = textBox(g1.texts[0]);
    expect(tb[3]).toBeLessThan(B[1]);
    // kótovací čára (svislá úsečka na x řady) dosahuje až za text
    const x0 = A[0] + base.offset;
    const ys = g1.polys.filter((p) => p.layer === "dim" && !p.fill && p.pts.every((q) => Math.abs(q[0] - x0) < 1e-6)).flatMap((p) => p.pts.map((q) => q[1]));
    expect(Math.min(...ys)).toBeLessThanOrEqual(tb[1] + 1e-6);
    expect(g1.polys.length).toBe(g0.polys.length + 1);
    void front;
  }, 300_000);

  it("totéž anglicky a německy (výstup a rozmístění nezávisí na jazyku)", async () => {
    for (const lang of ["en", "de"] as const) {
      setLang(lang);
      try {
        const x = await sheetOf([...PLECH, "výkres dokótovat"]);
        expect(overlaps(x).hits).toEqual([]);
        expect(linDims(x).some((a) => Math.abs(span(a) - 1.5) < 1e-6 && Math.abs(a.jog ?? 0) > 3)).toBe(true);
      } finally {
        setLang("cs");
      }
    }
  }, 300_000);
});

describe("VER6-DRAZKA-OSA – osa drážky se středem vně válce nepřetíná text kóty", () => {
  for (const d of [6, 8]) {
    it(`drážka kružnicí ${d} v 31 20: Chytré kóty i dokótovat bez překryvů (text × osa), úplnost drží`, async () => {
      const pre = await sheetOf(groove(d));
      expect(overlaps(pre).hits).toEqual([]);
      const x = await sheetOf([...groove(d), "výkres dokótovat", "výkres kontrola úplnosti", "výkres stav"]);
      expect(overlaps(x).hits).toEqual([]);
      expect(x.txt).toMatch(COMPLETE);
      expect(x.txt).toMatch(/Překryvy na listu: 0/);
      // celková výška 40 je na listu (jen v řadě, kterou osa nepřetíná)
      const h40 = linDims(x).find((a) => Math.abs(span(a) - 40) < 1e-6 && a.kind === "vertical");
      expect(h40).toBeTruthy();
      const w = withAnnotations(x.res, x.anns);
      const t40 = w.texts.find((q) => q.u === `dim:${h40!.id}`)!;
      const box = textBox(t40);
      const axes = w.polys.filter((p) => p.layer === "center").flatMap((p) => p.pts.slice(1).map((q, i) => [p.pts[i], q] as [Vec2, Vec2]));
      const crosses = axes.some(([p, q]) => Math.min(p[0], q[0]) <= box[2] && Math.max(p[0], q[0]) >= box[0] && Math.min(p[1], q[1]) <= box[3] && Math.max(p[1], q[1]) >= box[1]);
      expect(crosses).toBe(false);
    }, 300_000);
  }

  it("DimLayout: osa listu (vrstva „center“) vně obrysu je překážkou textu – kóta jde do další řady", () => {
    const v: PlacedView = { key: "front", px: 100, py: 100, s: 1, x0: -30, y0: -20, w: 60, h: 40 };
    const sheet = { views: [v], sheet: { name: "A3" as const, w: 420, h: 297 }, texts: [], titleBlock: undefined };
    // vodorovná osa ve výšce středu pohledu, vyčnívá 12 mm vpravo z obrysu (střed oblouku vně tělesa)
    const axis = { layer: "center" as const, pts: [[150, 120], [172, 120]] as Vec2[] };
    const req = { key: "len:all", view: "front", dir: "v" as const, a: [30, -20] as Vec2, b: [30, 20] as Vec2, sides: ["right" as const] };
    const free = new DimLayout({ ...sheet, polys: [] });
    expect(free.placeLin(req)).toEqual({ side: "right", row: 0 });
    const lay = new DimLayout({ ...sheet, polys: [axis] });
    const at = lay.placeLin(req);
    expect(at?.side).toBe("right");
    expect(at!.row).toBeGreaterThan(0);
    // a kontrola listu nad výsledkem souhlasí: bez osy 0, s osou v řadě 0 by byl text × osa
    const dimAt = (row: number): Dim => ({ id: "h", view: "front", type: "dim", kind: "vertical", a: [30, -20], b: [30, 20], offset: 8 + 7 * row });
    const res = { polys: [axis], texts: [], views: [v], scaleValue: 1, sheet: sheet.sheet, warnings: [] } as unknown as DrawingResult;
    const ov = (row: number) => sheetOverlaps(withAnnotations(res, [dimAt(row)])).byKind["text-axis"] ?? 0;
    expect(ov(0)).toBe(1);
    expect(ov(at!.row)).toBe(0);
    // osa, kterou Chytré kóty samy nakreslí (placeAxis – osa souměrnosti), je pro další texty překážkou stejně
    const own = new DimLayout({ ...sheet, polys: [] });
    own.placeAxis("sym:test", "front", [-30, 0], [72, 0]);
    expect(own.placeLin(req)!.row).toBeGreaterThan(0);
  });
});
