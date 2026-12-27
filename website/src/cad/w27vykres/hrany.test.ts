/** Doplňky výkresu z modelu, bod 1: skryté a tečné hrany zvlášť pro každý pohled – text cs/en/de, list, výstupy i skript dokumentu. */
import { beforeAll, expect, it } from "vitest";
import { docToScript } from "../doc-script";
import { toDxf, type DrawingOptions } from "../drawing";
import { computeDrawing } from "../drawing-dims-harness";
import { testKit } from "../w26vykres/testkit";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);

const DIL = ['nový díl "Víko"', "kvádr 90 60 30", "zaoblit 12 hrany svislé", "zaoblit 6 hrany horní", "díra 14 skrz v 25 30", "materiál 1.0570", "výkres nový", "výkres list A3", "výkres měřítko 1:1"];
const optsOf = (r: Awaited<ReturnType<typeof run>>) => r.ws.present().drawings![0].options as Partial<DrawingOptions>;

it("text cs/en/de, chyby, všechny pohledy najednou a skript dokumentu", async () => {
  const r = await run([...DIL, "výkres pohled přední skryté ano tečné tence", "drawing view top tangent off", "zeichnung ansicht links verdeckt nein tangenten dünn", "výkres pohled iso skryté ano tečné ne"]);
  expect(r.errors.map((e) => e.text)).toEqual([]);
  expect(optsOf(r).viewOpts).toEqual({ front: { hidden: true, tangent: "thin" }, top: { tangent: "off" }, left: { hidden: false, tangent: "thin" }, iso: { tangent: "off" } });
  expect(optsOf(r).isoView).toEqual({ style: "hidden" });
  for (const lang of ["cs", "en", "de"] as const) {
    const back = await run(docToScript(r.ws.present(), { lang } as never).text.split("\n"));
    expect(back.errors.map((e) => e.text)).toEqual([]);
    expect(optsOf(back).viewOpts, lang).toEqual(optsOf(r).viewOpts);
  }
  const all = await run([...DIL, "výkres pohled vše skryté ano tečné tence", "výkres pohled přední skryté auto tečné plně", "výkres ověřit výstup pdf", "výkres ověřit výstup dxf", "výkres ověřit výstup dwg"]);
  expect(all.errors.map((e) => e.text)).toEqual([]);
  expect(optsOf(all).viewOpts).toMatchObject({ top: { hidden: true, tangent: "thin" }, left: { hidden: true, tangent: "thin" } });
  expect(optsOf(all).viewOpts!.front).toBeUndefined();
  for (const f of ["PDF", "DXF", "DWG"]) expect(all.txt).toMatch(new RegExp(`${f}[^\n]*ověřen`));
  const e = await run([...DIL, "výkres pohled přední skryté možná", "výkres pohled přední tečné", "výkres pohled vše skryté ano posun 1 2"]);
  expect(e.errors).toHaveLength(3);
}, 300000);

it("list: čáry jen v daném pohledu, tečné tenké s mezerou u obrysu a na vlastní hladině, velikost pohledu beze změny", async () => {
  const r = await run(DIL);
  const calc = (viewOpts: DrawingOptions["viewOpts"]) => computeDrawing(r.ws.present(), { name: "V", number: "", material: "", author: "", revision: "", mass: "", date: "", tolerance: "", company: "" } as never, { sheet: "A3", scale: 1, dimensions: "none", centerLines: false, viewOpts });
  const base = await calc(undefined);
  const inView = (d: typeof base, key: string, layer: string) => {
    const v = d.views.find((x) => x.key === key)!;
    return d.polys.filter((p) => p.layer === layer && !p.fill && p.pts.every(([x, y]) => x > v.px - 0.1 && x < v.px + v.w * v.s + 0.1 && y > v.py - 0.1 && y < v.py + v.h * v.s + 0.1));
  };
  expect(base.polys.some((p) => p.layer === "hidden" || p.tan)).toBe(false);
  const d = await calc({ front: { hidden: true, tangent: "thin" }, top: { tangent: "off" } });
  expect(inView(d, "front", "hidden").length).toBeGreaterThan(1);
  expect(inView(d, "top", "hidden")).toHaveLength(0);
  expect(inView(d, "left", "hidden")).toHaveLength(0);
  const thin = inView(d, "front", "thin");
  // konec zaoblení 6 nahoře = vodorovná tečná hrana přes celou šířku 90, na obou koncích 1 mm před obrysem
  const v = d.views.find((x) => x.key === "front")!;
  const y6 = v.py + 6;
  const top6 = thin.filter((p) => p.pts.every((q) => Math.abs(q[1] - y6) < 0.01)).flatMap((p) => p.pts.map((q) => q[0] - v.px));
  expect(Math.min(...top6)).toBeCloseTo(1, 1);
  expect(Math.max(...top6)).toBeCloseTo(89, 1);
  expect(thin.every((p) => p.width === 0.25)).toBe(true);
  // vypnuté tečné hrany v půdorysu: ubyly čáry, obrys (4 rohy R12) zůstal
  expect(inView(d, "top", "visible").length).toBeLessThan(inView(base, "top", "visible").length);
  for (const k of ["front", "top", "left"]) {
    const [a, b] = [base, d].map((x) => x.views.find((q) => q.key === k)!);
    expect([b.px, b.py, b.w, b.h].map((n) => Math.round(n * 1e4))).toEqual([a.px, a.py, a.w, a.h].map((n) => Math.round(n * 1e4)));
  }
  const dxf = toDxf(d.sheet.h, d.polys, d.texts);
  expect(dxf).toMatch(/LINE\s+8\s+TECNE/);
  expect(toDxf(base.sheet.h, base.polys, base.texts)).not.toMatch(/TECNE/);
}, 300000);
