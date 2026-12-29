/** Doplňky výkresu z modelu, bod 2: kóty šikmých ploch v novém výkresu, vynesený a sklopený průřez (ISO 128-3). */
import { beforeAll, expect, it } from "vitest";
import { docToScript } from "../doc-script";
import type { DrawingOptions } from "../drawing";
import { computeDrawing } from "../drawing-dims-harness";
import type { DrawingAnnotation } from "../types";
import { testKit } from "../w26vykres/testkit";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);
type R = Awaited<ReturnType<typeof run>>;
const sheet = (r: R) => r.ws.present().drawings![0];
const cutsOf = (r: R) => (sheet(r).options as Partial<DrawingOptions>).cuts ?? [];
const META = { name: "V", number: "", material: "", author: "", revision: "", mass: "", date: "", tolerance: "", company: "" } as never;

const HRIDEL = ['nový díl "Hřídel"', "válec 40 160 osa x", "kvádr 40 12 10 v 40 -6 15 odečíst", "materiál 1.0570", "výkres nový", "výkres list A3", "výkres měřítko 1:1"];

it("šikmá plocha: nový výkres ji okótuje sám (úhel 45°), smazaná kóta se nevrátí a nic není dvakrát", async () => {
  const D = ['nový díl "Držák"', "skica XZ: čára 0 0 80 0 80 20 50 50 0 50 0 0", "vysunout 40", "materiál 1.0570", "výkres nový", "výkres stav"];
  const r = await run(D);
  expect(r.errors.map((e) => e.text)).toEqual([]);
  const angles = (x: R) => sheet(x).annotations.filter((a): a is Extract<DrawingAnnotation, { type: "dim" }> => a.type === "dim" && a.kind === "angle");
  expect(angles(r)).toHaveLength(1);
  const re = await run([...D, "výkres kóty", "výkres dokótovat"]);
  expect(angles(re)).toHaveLength(1);
}, 300000);

it("vynesený a sklopený průřez: text cs/en/de, geometrie listu, skript, smazání, zpětné čtení výstupů", async () => {
  const r = await run([...HRIDEL, "výkres řez vynesený přední x 60,5", "drawing section revolved front x 90.5", "zeichnung schnitt herausgezogen vorne punkte 120 -20 120 20", "výkres dokótovat", "výkres ověřit výstup pdf", "výkres ověřit výstup dxf", "výkres ověřit výstup dwg"]);
  expect(r.errors.map((e) => e.text)).toEqual([]);
  expect(r.txt).not.toMatch(/nevyužit/);
  expect(cutsOf(r).map((c) => [c.label, c.form])).toEqual([["A", "removed"], ["S1", "revolved"], ["B", "removed"]]);
  for (const f of ["PDF", "DXF", "DWG"]) expect(r.txt).toMatch(new RegExp(`${f}[^\n]*ověřen`));

  const res = await computeDrawing(r.ws.present(), META, { ...(sheet(r).options as object), dimensions: "none" } as never);
  const front = res.views.find((v) => v.key === "front")!;
  const [b, s] = ["cut:A", "cut:S1"].map((k) => res.extraViews!.find((x) => x.key === k)!);
  // vynesený: jen řezná plocha Ø40 s drážkou 12 nahoře (20 + √(20² − 6²) = 39,08), mimo pohled; sklopený: tentýž kruh uvnitř pohledu, na jeho ose
  expect([b.w, b.h]).toEqual([expect.closeTo(40, 1), expect.closeTo(39.08, 1)]);
  expect(b.y >= front.py + front.h || b.y + b.h <= front.py || b.x >= front.px + front.w || b.x + b.w <= front.px).toBe(true);
  expect(s.x + s.w / 2).toBeCloseTo(front.px + 90.5 - front.x0, 1);
  const rev = res.polys.filter((p) => p.rev);
  expect(rev.length).toBeGreaterThan(5);
  expect(rev.every((p) => p.layer !== "visible")).toBe(true);

  for (const lang of ["cs", "en", "de"] as const) {
    const back = await run(docToScript(r.ws.present(), { lang } as never).text.split("\n"));
    // ručně doplněné kóty skript nepřenáší (sám to píše v hlavičce), hlásí se jen jejich neúplnost
    expect(back.errors.map((e) => e.text).filter((x) => !/kóty neúplné/.test(x))).toEqual([]);
    expect(cutsOf(back).map((c) => c.form).sort(), lang).toEqual(["removed", "removed", "revolved"]);
  }
  const del = await run([...HRIDEL, "výkres řez sklopený přední x 90", "výkres řez smazat S1"]);
  expect(del.errors.filter((e) => !/kóty neúplné/.test(e.text))).toHaveLength(0);
  expect(cutsOf(del)).toHaveLength(0);
}, 400000);

it("průřez mimo díl nebo lomenou čarou je chyba a list zůstane beze změny", async () => {
  const r = await run([...HRIDEL, "výkres řez vynesený přední x 400", "výkres řez sklopený přední body 0 0 10 0 10 10"]);
  const err = r.errors.map((e) => e.text).join("\n");
  expect(err).toMatch(/neprotíná/);
  expect(err).toMatch(/2 body|x1 y1 x2 y2/);
  expect(cutsOf(r)).toHaveLength(0);
}, 200000);
