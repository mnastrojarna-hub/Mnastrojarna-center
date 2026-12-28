/** Dokótovat: nahuštěné drobné kóty a skoro stejné průměry do zvětšeného detailu; popisy, jak je vidí oko. */
import { beforeAll, describe, expect, it } from "vitest";
import { docToScript } from "../doc-script";
import { toDxf, STANDARD_SCALES, withAnnotations, type DetailView, type DrawingOptions, type DrawingResult, type DText, type PlacedView, type Poly } from "../drawing";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import { annLabel } from "../drawing-marks";
import { sheetOverlaps } from "../drawing-overlaps";
import type { DetailDimRef, DrawingAnnotation, Vec2 } from "../types";
import { overlapsAll } from "../w26vykres/frame-gap";
import { testKit } from "../w26vykres/testkit";
import { calloutsOnHatch, calloutTextHits, hiddenLeaders } from "./callout-hits";
import { revealCallouts } from "./clear-hits";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);

const SHEET = "výkres A3 na šířku pohledy přední,horní,iso řez XZ skryté ne osy ano tabulka děr ne";
/** kroužek s břitem: čtyři průměry Ø60 až Ø63,2 na výšce 7 mm */
const RING = ['nový díl "Kroužek s břitem"', "materiál plast", "skica XZ: čára 30 0 31 2 30.4 5 31.6 7 30.8 9 30.8 12 45 12 45 0 uzavřít", "rotovat"];
const STEP = ['nový díl "Deska se stupněm"', "materiál ocel", "kvádr 240 160 12 v 0 -80 0", "skica XY odsazení 12: čára 150 10 154 10 154 15 159 15 159 19 164 19 164 26 150 26 uzavřít", "vysunout 8 přidat"];

async function sheet(lines: string[]) {
  const r = await run(lines);
  const doc = r.ws.present();
  const s = doc.drawings![0];
  const base = (await run.kernel.drawing(doc, sheetMeta(doc, s, 0), sheetOptions(s))) as DrawingResult;
  const res = withAnnotations(base, s.annotations);
  const details = (s.options as { details?: DetailView[] }).details ?? [];
  const inDetail = s.annotations.filter((a) => (a as { det?: DetailDimRef }).det);
  return { r, doc, s, base, res, details, inDetail, txt: r.txt, label: (a: DrawingAnnotation) => annLabel(res.views, a) };
}
const complete = (q: Awaited<ReturnType<typeof sheet>>) => {
  expect(q.r.errors.map((e) => e.text)).toEqual([]);
  expect(q.txt).not.toMatch(/chybí:/);
  expect(overlapsAll(q.res)).toBe(0);
};

describe("dokótovat: detail pro nahuštěné kóty", () => {
  it("skoro stejné průměry a krátké výšky na malém místě jdou do detailu a v řezu nezůstanou", async () => {
    const q = await sheet([...RING, SHEET, "výkres dokótovat", "výkres export pdf"]);
    complete(q);
    expect(q.details).toHaveLength(1);
    const d = q.details[0];
    expect(STANDARD_SCALES).toContain(d.scale);
    expect(d.scale).toBeGreaterThanOrEqual(2 * q.res.scaleValue);
    expect(q.res.texts.some((t) => t.s === `${d.label} (${d.scale}:1)`)).toBe(true);
    expect(q.res.texts.filter((t) => t.bold && t.s === d.label)).toHaveLength(1);
    expect(q.inDetail.map(q.label).sort()).toEqual(["2", "5", "7", "Ø60", "Ø60,8", "Ø62", "Ø63,2"]);
    expect(q.s.annotations.filter((a) => a.view === "section")).toEqual([]);
    // hodnota na listu je skutečný průměr, kótovací čára jen od jedné strany
    for (const v of ["Ø60", "Ø60,8", "Ø62", "Ø63,2"]) expect(q.res.texts.filter((t) => t.s === v)).toHaveLength(1);
    // čitelné vynášecí čáry: aspoň 1,5 mm od sebe
    const xs = q.inDetail.filter((a) => q.label(a).startsWith("Ø")).map((a) => (a as { det?: DetailDimRef }).det!.p1[0] * d.scale).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(1.4);
  }, 120000);

  it("drobný stupňovitý tvar uprostřed desky: kóty v detailu, poloha tvaru zůstane v pohledu, opakování nic nezmění", async () => {
    const q = await sheet([...STEP, SHEET, "výkres dokótovat"]);
    complete(q);
    expect(q.details).toHaveLength(1);
    expect(q.inDetail.map(q.label).sort()).toEqual(["4", "4", "5", "5", "5", "7"]);
    const top = q.s.annotations.filter((a) => a.view === "top").map(q.label);
    expect(top).toEqual(expect.arrayContaining(["150", "240", "160"]));
    expect(top.filter((x) => /^[457]$/.test(x))).toEqual([]);
    const again = await sheet([...STEP, SHEET, "výkres dokótovat", "výkres dokótovat"]);
    expect(again.details).toHaveLength(1);
    expect(again.s.annotations.map(again.label).sort()).toEqual(q.s.annotations.map(q.label).sort());
  }, 120000);

  it("rozvržení pohledů se detailem nezmění a kóta v detailu projde do DXF", async () => {
    const q = await sheet([...STEP, SHEET, "výkres dokótovat"]);
    const o = sheetOptions(q.s) as Partial<DrawingOptions>;
    const bare = (await run.kernel.drawing(q.doc, sheetMeta(q.doc, q.s, 0), { ...o, details: [] } as DrawingOptions)) as DrawingResult;
    expect(q.res.views.map((v) => [v.key, v.px, v.py, v.s])).toEqual(bare.views.map((v) => [v.key, v.px, v.py, v.s]));
    expect(toDxf(q.res.sheet.h, q.res.polys, q.res.texts)).toContain(`${q.details[0].label} (${q.details[0].scale}:1)`);
  }, 120000);

  it("kótu zadanou ručně dokótovat do detailu nepřesune", async () => {
    const q = await sheet([...RING, SHEET, "výkres kóta vodorovná řez 31 2 -31 2", "výkres dokótovat"]);
    expect(q.r.errors.map((e) => e.text)).toEqual([]);
    const own = q.s.annotations.filter((a) => a.view === "section" && a.type === "dim");
    expect(own.map(q.label)).toContain("62");
    expect(q.inDetail.map(q.label)).not.toContain("62");
  }, 120000);

  it("díl bez nahuštěných kót detail nedostane", async () => {
    const q = await sheet(['nový díl "Deska"', "materiál ocel", "kvádr 120 80 15 v -60 -40 0", "díra 10 skrz v -40 -20 15", "díra 10 skrz v 40 20 15", SHEET, "výkres dokótovat"]);
    complete(q);
    expect(q.details).toEqual([]);
  }, 120000);

  it("textový skript detail bez jeho kót nezapíše a řekne to", async () => {
    const q = await sheet([...STEP, SHEET, "výkres dokótovat"]);
    const t = docToScript(q.doc).text;
    expect(t).not.toMatch(/^výkres detail/m);
    expect(t).toMatch(/detail B listu .* založilo dokótování/);
  }, 120000);
});

describe("kontrola listu: popisy s odkazem, jak je vidí oko", () => {
  const text = (u: string, x: number, y: number, s: string): DText => ({ x, y, s, size: 3.5, layer: "dim", u }) as DText;
  const line = (u: string, pts: Vec2[], fill = false): Poly => ({ layer: "dim", pts, u, ...(fill ? { fill: true } : {}) }) as Poly;

  it("čára nebo šipka jiné kóty v textu popisu je překryv, vlastní odkaz a sousední kóta ne", () => {
    const t = text("callout:c1", 100, 50, "4× Ø9 skrz");
    expect(calloutTextHits({ texts: [t], polys: [line("dim:d1", [[105, 20], [105, 80]])] })).toHaveLength(1);
    const arrow = calloutTextHits({ texts: [t], polys: [line("dim:d1", [[114, 49], [118, 48], [118, 50], [114, 49]], true)] });
    expect(arrow.map((h) => h.arrow)).toEqual([true]);
    expect(calloutTextHits({ texts: [t], polys: [line("callout:c1", [[105, 20], [105, 80]]), line("dim:d1", [[125, 20], [125, 80]])] })).toEqual([]);
  });

  it("text popisu na šrafách řezu", () => {
    const t = text("callout:c1", 100, 50, "2×45°");
    const hatch = (x: number): Poly => ({ layer: "hatch", pts: [[x, 60], [x + 20, 40]] }) as Poly;
    expect(calloutsOnHatch({ texts: [t], polys: [hatch(95)] })).toHaveLength(1);
    expect(calloutsOnHatch({ texts: [t], polys: [hatch(130)] })).toEqual([]);
  });

  /** pouzdro se sražením dutiny: v nárysu skryté, v řezu vidět */
  const BUSH = ['nový díl "Pouzdro"', "materiál ocel", "skica XZ: čára 20 0 20 30 24 34 24 50 40 50 40 0 uzavřít", "rotovat", SHEET.replace("skryté ne", "skryté ano")];
  const ghost = (v: PlacedView, more: Partial<DrawingAnnotation> = {}): DrawingAnnotation => ({ id: "cx", type: "callout", view: v.key, tip: [24, -34], at: [60, -60], lines: ["4×45°"], auto: "cham:test", ...more }) as DrawingAnnotation;

  it("odkaz na skrytou hranu: kontrola ho hlásí a dokótovat ho přesune do řezu, kde je hrana vidět", async () => {
    const q = await sheet(BUSH);
    const v = q.base.views.find((x) => x.key === "front")!;
    const anns = [ghost(v)];
    const res = withAnnotations(q.base, anns);
    expect(hiddenLeaders(res).map((h) => [h.view, h.to])).toEqual([["front", "section"]]);
    expect(sheetOverlaps(res).byKind["leader-hidden"]).toBe(1);
    const r = revealCallouts(q.base, anns);
    expect(r.moved).toEqual([{ id: "cx", to: "section" }]);
    expect(r.off).toEqual(["cham:test"]);
    expect(r.anns[0]).toMatchObject({ view: "section", filled: true, covers: ["cham:test"] });
    expect(overlapsAll(withAnnotations(q.base, r.anns))).toBe(0);
    // popis umístěný uživatelem zůstane
    const own = [ghost(v, { placed: "user" } as Partial<DrawingAnnotation>)];
    expect(revealCallouts(q.base, own).anns).toEqual(own);
  }, 120000);

  it("sražení dutiny se popíše rovnou v řezu na viditelné hraně a mimo šrafy", async () => {
    const q = await sheet(['nový díl "Pouzdro se sražením"', "materiál ocel", "skica XZ: čára 20 0 20 46 24 50 60 50 60 36 40 36 40 0 uzavřít", "rotovat", BUSH[4], "výkres dokótovat"]);
    complete(q);
    const c = q.s.annotations.filter((a) => a.type === "callout" && /4×45°/.test(q.label(a)));
    expect(c.map((a) => a.view)).toEqual(["section"]);
    expect(hiddenLeaders(q.res)).toEqual([]);
    expect(calloutsOnHatch(q.res)).toEqual([]);
  }, 120000);
});
