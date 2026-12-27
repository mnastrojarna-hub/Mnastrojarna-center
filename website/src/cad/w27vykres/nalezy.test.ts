/** Nálezy ze strojařského čtení listů: souměrná drážka, odvozený úhel, písmeno prvního řezu, první řada kót, náhled vzhledu. */
import { beforeAll, expect, it } from "vitest";
import { textBox, type DrawingOptions, type PlacedView } from "../drawing";
import { missingItems } from "../dim-complete";
import { fillDims } from "../drawing-dimcheck";
import { computeDrawing } from "../drawing-dims-harness";
import type { DrawingAnnotation } from "../types";
import { testKit } from "../w26vykres/testkit";
import { derivedAngle } from "./angle-or-length";
import { lookPreview } from "./dim-look-preview";
import { rowsOutside } from "./rows-outside";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);
const META = { name: "V", number: "", material: "", author: "", revision: "", mass: "", date: "", tolerance: "", company: "" } as never;
type R = Awaited<ReturnType<typeof run>>;
type Dim = Extract<DrawingAnnotation, { type: "dim" }>;
const sheet = (r: R) => r.ws.present().drawings![0];
const opts = (r: R) => sheet(r).options as Partial<DrawingOptions>;
const dims = (r: R) => sheet(r).annotations.filter((a): a is Dim => a.type === "dim");
/** délkové kóty pohledu ve směru `k` (0 = vodorovné) */
const lens = (r: R, view: string, k: 0 | 1) => dims(r).flatMap((a) => (a.view === view && a.kind === (k ? "vertical" : "horizontal") ? [Math.round(Math.abs((a as unknown as { b: number[] }).b[k] - (a as unknown as { a: number[] }).a[k]) * 100) / 100] : [])).sort((x, y) => x - y);
const HRIDEL = ['nový díl "Hřídel"', "válec 40 160 osa x", "kvádr 40 12 10 v 40 -6 15 odečíst", "materiál 1.0570", "výkres nový", "výkres list A3", "výkres měřítko 1:1"];

it("drážka souměrná k ose má jednu šířku 12, nesouměrná polohy boků; úplnost kót platí", async () => {
  const r = await run([...HRIDEL, "výkres dokótovat", "výkres stav"]);
  expect(r.errors.map((e) => e.text)).toEqual([]);
  expect(lens(r, "top", 1).filter((x) => x !== 40)).toEqual([12]);
  const n = await run([...HRIDEL.map((l) => l.replace("40 -6 15", "40 -4 15")), "výkres dokótovat", "výkres stav"]);
  expect(n.errors.map((e) => e.text)).toEqual([]);
  const v = lens(n, "top", 1).filter((x) => x !== 40);
  expect(v).toHaveLength(2);
  expect(v).not.toContain(26);
}, 300000);

it("odvozený úhel (30,96°) se nekótuje, kótují se délky; 45° a neokrouhlé délky zůstanou úhlem", async () => {
  expect([45, 30, 7.5, 30.96, 89.1].map(derivedAngle)).toEqual([false, false, false, true, true]);
  const klin = (pts: string, ...x: string[]) => run(['nový díl "Klín"', `skica XZ: čára ${pts}`, "vysunout 50", "materiál 1.0570", "výkres A3 na šířku měřítko 1:1", ...x, "výkres stav"]);
  const r = await klin("0 0 100 0 100 15 70 45 25 45 0 30 0 0");
  expect(r.errors.map((e) => e.text)).toEqual([]);
  expect(dims(r).filter((a) => a.kind === "angle")).toHaveLength(1);
  expect(lens(r, "front", 1)).toEqual([30, 45]);
  expect(lens(r, "front", 0)).toContain(25);
  // totéž na listu bez Chytrých kót: doplnění z kontroly kót zvolí délky
  const res = await computeDrawing(r.ws.present(), META, { ...(sheet(r).options as object), dimensions: "none" } as never);
  const f = fillDims(r.ws.present(), res as never, [], opts(r), { passes: 4 });
  expect(f.after && missingItems(f.after).map((x) => x.label)).toEqual([]);
  expect(f.added.filter((x) => x.ann.type === "dim" && x.ann.kind === "angle" && derivedAngle(x.item.value))).toHaveLength(0);
  const q = await klin("0 0 100 0 100 45 25,37 45 0 30,123 0 0", "výkres dokótovat");
  expect(q.errors.map((e) => e.text)).toEqual([]);
  expect(dims(q).filter((a) => a.kind === "angle")).toHaveLength(1);
}, 400000);

it("první popsaný řez je A; řez A–A zapnutý později si písmeno vezme a odkazy zůstanou", async () => {
  const r = await run([...HRIDEL, "výkres řez sklopený přední x 90", "výkres řez vynesený přední x 60", "výkres detail řez A v 0 0 poloměr 5 měřítko 2:1"]);
  expect(r.errors.map((e) => e.text).filter((x) => !/kóty neúplné/.test(x))).toEqual([]);
  expect(opts(r).cuts!.map((c) => c.label)).toEqual(["S1", "A"]);
  expect(opts(r).details!.map((x) => [x.label, x.view])).toEqual([["B", "cut:A"]]);
  const s = await run([...HRIDEL, "výkres řez vynesený přední x 60", "výkres řez XZ"]);
  expect(opts(s).section).toBeTruthy();
  expect(opts(s).cuts!.map((c) => c.label)).toEqual(["B"]);
  expect(s.txt).toMatch(/písmeno A má řez A–A/);
  const t = await run([...HRIDEL, "výkres řez XZ", "výkres řez vynesený přední x 60"]);
  expect(opts(t).cuts!.map((c) => c.label)).toEqual(["B"]);
}, 400000);

it("řada kóty u obrysu se posune do první řady mimo obrys, další za ni a řada uvnitř zůstane", () => {
  const v = { key: "top", px: 10, py: 10, s: 1, x0: 0, y0: 0, w: 160, h: 40 } as unknown as PlacedView;
  const d = (id: string, to: number, line: number) => ({ id, type: "dim", view: "top", kind: "horizontal", a: [0, 30], b: [to, 30], offset: line - 30 }) as unknown as DrawingAnnotation;
  const out = rowsOutside([v], [d("a", 40, 30.1), d("b", 80, 37), d("c", 110, 44), d("d", 140, 51), d("x", 150, 44)], new Set(["a", "b", "c", "d"])) as unknown as { offset: number }[];
  expect(out.map((a) => a.offset + 30)).toEqual([30.1, 37, 51, 58, 44].map((x) => expect.closeTo(x, 1)));
});

it("náhled vzhledu kót: hodnoty mezi vynášecími čarami, nic přes okraj, i s velkým písmem", () => {
  for (const text of [1.8, 3.5, 5.5, 10]) {
    const p = lookPreview({ text });
    const box = (re: RegExp) => textBox(p.texts.find((t) => re.test(t.s))!) as unknown as [number, number, number, number];
    const h = p.H;
    for (const t of p.texts) {
      const [x0, y0, x1, y1] = textBox(t) as unknown as [number, number, number, number];
      expect([x0 >= 0, y0 >= 0, x1 <= p.W, y1 <= h], `${text} ${t.s} ${[x0, y0, x1, y1].map(Math.round)} v ${p.W}×${h}`).toEqual([true, true, true, true]);
    }
    const [, y0, , y1] = box(/±/);
    const plate = p.polys[0].pts.map((q) => q[1]);
    expect(y0).toBeGreaterThan(Math.min(...plate));
    expect(y1).toBeLessThan(Math.max(...plate));
  }
});
