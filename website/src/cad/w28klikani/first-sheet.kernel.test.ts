/** MO28-113 až 115: první list z kroku „Výkres“ na vymyšlených dílech – díra přes přírubu, celková délka, průřez listem, krátké odkazy */
import { beforeAll, describe, expect, it } from "vitest";
import { isMissing } from "../dim-complete";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import { annToSheet, withAnnotations, type DrawingResult } from "../drawing";
import { sheetDimCheck } from "../drawing-dimcheck";
import { drawExtras } from "../engine/asm-status";
import { testKit } from "../w26vykres/testkit";
import type { DrawingAnnotation, DrawingDoc, Vec2 } from "../types";
import { bladeMid } from "./blade-cut";
import { firstSection } from "./first-section";
import { through } from "./clear-angles";
import { edgeSpan, flankPairs } from "./flank-pairs";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => void (run = await testKit()), 120000);

type Smart = DrawingResult & { smart: { annotations: DrawingAnnotation[]; report: { skipped: string[] } } };
/** list jako z kroku „Výkres“: nový list, řez podle firstSection, Chytré kóty */
async function sheetOf(lines: string[], opts: Record<string, unknown> = {}) {
  const x = await run([...lines, "výkres nový"]);
  // rychlý první list smí být neúplný (doplní ho „Doplnit vše“), stavba modelu ne
  expect(x.errors.map((e) => e.text).filter((t) => !/^list List 1: (kóty neúplné|střed oblouku)/.test(t))).toEqual([]);
  let s: DrawingDoc = { ...x.doc.drawings![0], options: { ...x.doc.drawings![0].options, ...opts } };
  const draw = async () => {
    const d = { ...x.doc, drawings: [s] };
    return (await run.kernel.drawing(d, sheetMeta(d, s, 0, await drawExtras(x.ws as never, run.kernel as never, d)), sheetOptions(s))) as Smart;
  };
  let r = await draw();
  const pick = firstSection(r, sheetOptions(s), false);
  if (pick) {
    s = { ...s, options: { ...s.options, ...pick } as never };
    r = await draw();
  }
  const anns = r.smart.annotations;
  const calls = anns.flatMap((a) => (a.type === "callout" ? [a.lines.join(" ")] : []));
  const lens = anns.flatMap((a) => (a.type === "dim" && (a.kind === "horizontal" || a.kind === "vertical") ? [Math.round(Math.abs(a.kind === "horizontal" ? a.b[0] - a.a[0] : a.b[1] - a.a[1]) * 100) / 100] : []));
  return { x, s, r, pick, anns, calls, lens, dc: () => sheetDimCheck({ ...x.doc, drawings: [{ ...s, annotations: anns }] }, withAnnotations(r, anns), anns, sheetOptions(s)) };
}

/** trubka s přírubou 20 mm a 24 dírami zadanými hloubkou 30 */
const CASE = ["nový díl \"Zkušební skříň\"", "skica XZ: čára 0 300 400 300 400 360 380 360 380 310 0 310 uzavřít", "rotovat osa X", "díra 11 hloubka 30 v 400 0 340 osa X", "pole kruhové 24 osa X"];

describe("MO28-113: díra hlubší než příruba je „skrz“", () => {
  it("příruba 20 mm a hloubka 30 → „24× Ø11 skrz“, kontrola listu hloubku nechce", async () => {
    const q = await sheetOf(CASE);
    expect(q.calls.filter((t) => t.includes("Ø11"))).toHaveLength(1);
    expect(q.calls.find((t) => t.includes("Ø11"))).toMatch(/^24× Ø11 skrz/);
    expect(q.calls.join()).not.toContain("↧30");
    expect(q.dc()!.items.filter((i) => isMissing(i) && /hloubka/.test(i.label))).toEqual([]);
  }, 120000);

  it("slepá díra, ucho vidlice a díra do dutiny zůstanou s hloubkou", async () => {
    const depth = async (lines: string[]) => (await sheetOf(["nový díl \"Zkouška\"", ...lines])).calls.find((t) => t.includes("Ø8")) ?? "";
    expect(await depth(["deska 60 60 20", "díra 8 hloubka 12 v 15 10"])).toContain("↧12");
    expect(await depth(["deska 60 60 40", "kvádr 60 60 20 v 0 0 10 odebrat", "díra 8 hloubka 12 v 15 10 40"])).toMatch(/Ø8 ↧/);
    expect(await depth(["deska 60 60 40", "válec 20 60 v 0 -30 20 osa Y odebrat", "díra 8 hloubka 15 v 0 10 40"])).toMatch(/Ø8 ↧/);
  }, 180000);
});

describe("MO28-114: celková délka, průřez listem, šířky zámku", () => {
  it("dutý rotační díl má na prvním listu celkovou délku", async () => {
    expect((await sheetOf(CASE)).lens).toContain(400);
  }, 120000);

  const BLADE = [
    "nový díl \"Zkušební lopatka\"",
    "skica počátek 0 0 0 normála 0 -0.99756405 0.06975647 osax 1 0 0: čára -60 500 60 500 60 510 20 510 20 525 38 525 38 540 -38 540 -38 525 -20 525 -20 510 -60 510 uzavřít",
    "rotovat 8 osa X",
    "skica XY odsazení 300: spline -45 5 -15 12 20 8 45 -6 44 -8 20 1 -15 4 -44 3 uzavřít",
    "skica XY odsazení 503: spline -45 8 -15 14 20 6 45 -10 44 -12 20 -1 -15 6 -44 6 uzavřít",
    "šablonovat \"Skica 2\" \"Skica 3\"",
  ];
  it("lopatka dostane vynesený průřez a šířky krčku i hlavy zámku", async () => {
    const q = await sheetOf(BLADE);
    expect(q.pick?.cuts?.[0]).toMatchObject({ form: "removed", parent: "front" });
    expect(q.r.extraViews?.some((v) => v.form === "removed" && v.parts === 1)).toBe(true);
    expect(q.lens).toEqual(expect.arrayContaining([40, 76]));
  }, 120000);

  it("hodnoty úhlů boků zámku nepřetíná čára jiné kóty (MO28-115)", async () => {
    const q = await sheetOf(BLADE);
    const ang = q.anns.filter((a) => a.type === "dim" && a.kind === "angle");
    expect(ang.length).toBeGreaterThan(0);
    const r = withAnnotations(q.r, q.anns);
    for (const a of ang) expect(through(r, a.id)).toBe(0);
  }, 120000);

  it("výkres auto umístí průřez listem na hotový list", async () => {
    const x = await run([...BLADE, "výkres nový", "výkres auto"]);
    const o = x.doc.drawings![0].options as { cuts?: { form?: string; at?: Vec2 }[] };
    expect(o.cuts?.[0]?.form).toBe("removed");
    expect(o.cuts?.[0]?.at).toBeTruthy();
    expect(x.txt).toMatch(/průřez A–A ukazuje profil listu/);
  }, 240000);

  it("kostka ani hřídel průřez listem nedostanou", async () => {
    expect((await sheetOf(["nový díl \"Deska\"", "deska 60 40 20"])).pick).toBeNull();
    expect(bladeMid({ bbox: [[0, 0, 0], [10, 10, 100]], others: [] })).toBeNull();
    // krátká vypouklá plocha (oblý vršek) není list
    expect(bladeMid({ bbox: [[0, 0, 0], [50, 50, 20]], others: [{ face: 1, area: 2600, type: "BSPLINE_SURFACE", arcs: [], box: [[0, 0, 10], [50, 50, 20]] }] })).toBeNull();
  }, 120000);

  it("souměrné boky: dvojice podle středu dílu, bez vnějších boků a nesouměrných ploch", () => {
    const pl = (x: number) => ({ n: [1, 0, 0] as [number, number, number], c: [x, 0, 0] as [number, number, number], area: 1, face: 0, circles: [] });
    expect(flankPairs({ bbox: [[-60, -5, 0], [60, 5, 10]], planes: [-60, -38, -20, 7, 20, 38, 60].map(pl) })).toEqual([{ k: 0, lo: -20, hi: 20 }, { k: 0, lo: -38, hi: 38 }]);
    expect(edgeSpan({ ents: [{ t: "line", a: [5, 1], b: [5, 9] }, { t: "line", a: [5, 20], b: [5, 30], hidden: true }] } as never, 0, 5)).toEqual([1, 9]);
  });
});

describe("MO28-115: krátké odkazy ve velkém pohledu", () => {
  it("díry uprostřed velkého kola mají popis uvnitř pohledu, ne odkazem přes celé kolo", async () => {
    const q = await sheetOf(["nový díl \"Zkušební kolo\"", "válec 3000 40 osa X", "díra 900 v 40 0 0 osa X", "díra 13 v 40 0 550 osa X", "pole kruhové 24 osa X"]);
    const c = q.anns.find((a) => a.type === "callout" && a.lines.join().includes("24× Ø13")) as Extract<DrawingAnnotation, { type: "callout" }>;
    expect(c).toBeTruthy();
    const [tip, at] = [c.tip, c.at].map((p) => annToSheet(q.r.views, c.view, p as Vec2));
    expect(Math.hypot(tip[0] - at[0], tip[1] - at[1])).toBeLessThan(45);
    const v = q.r.views.find((w) => w.key === c.view)!;
    expect(at[0] > v.px && at[0] < v.px + v.w * v.s && at[1] > v.py && at[1] < v.py + v.h * v.s).toBe(true);
  }, 180000);
});
