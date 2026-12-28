/** Díl s plochou z křivky (spline) skici: oběžné kolo, tvarová deska – oblouky, kterými se křivka staví, na výkres nepatří. */
import { beforeAll, describe, expect, it } from "vitest";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import { withAnnotations, type DrawingResult } from "../drawing";
import { annLabel } from "../drawing-marks";
import { overlapsAll } from "../w26vykres/frame-gap";
import { testKit } from "../w26vykres/testkit";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);

async function sheet(lines: string[]) {
  const r = await run([...lines, "výkres dokótovat", "výkres stav"]);
  const doc = r.ws.present();
  const s = doc.drawings![0];
  const base = (await run.kernel.drawing(doc, sheetMeta(doc, s, 0), sheetOptions(s))) as DrawingResult;
  const res = withAnnotations(base, s.annotations);
  return { r, s, res, txt: r.txt, all: s.annotations.map((a) => `${annLabel(res.views, a)} @${a.view}`), view: (k: string) => res.views.find((v) => v.key === k)! };
}

describe("plochy z křivky skici", () => {
  it("oběžné kolo s nábojem po křivce: bez R mezivýpočtu, středy oblouků bez výhrad, úhel šikmé díry na ose, kóty v rámu", async () => {
    const q = await sheet([
      'nový díl "Kolo"',
      "materiál ocel",
      "skica XZ: čára 40 60 14 60 14 0 110 0 110 8; spline 110 8 85 10 62 20 48 38 40 60",
      "rotovat",
      "skica XY odsazení 4: oblouk 46 0 72 14 104 18; čára 104 18 103 22; oblouk 103 22 70 18 45 4; čára 45 4 46 0",
      "vysunout 38 přidat",
      "pole kruhové 6 osa Z",
      "díra 6 skrz v 26 0 60 sklon 13.5",
      "pole kruhové 6 osa Z",
      "výkres A2 na šířku pohledy přední,horní,iso řez XZ skryté ne osy ano tabulka děr ne",
    ]);
    // dřív: „6× R87,1“ po úsecích křivky, ✗ drawing.arc-center u obou stran náboje
    expect(q.r.errors.map((e) => e.text)).toEqual([]);
    expect(q.txt).not.toMatch(/Středy oblouků \(R16\): \d+\/\d+ určeno –|chybí:/);
    expect(q.all.filter((t) => /76,5°|13,5°/.test(t))).toHaveLength(1);
    expect(q.txt).not.toMatch(/neleží na geometrii|mimo list|mimo rám/);
    expect(overlapsAll(q.res)).toBe(0);
    // „6× … rovnoměrně“: poloha jedné lopatky, ne každé zvlášť
    expect(q.txt).toMatch(/6× [^\n]*rovnoměrně/);
    expect(q.all.filter((t) => t.endsWith("@top")).length).toBeLessThan(18);
    expect(q.all.filter((t) => /(^|× )R\d/.test(t)).every((t) => /^6× /.test(t))).toBe(true);
    // náboj shora: vnější Ø, horní čelo, otvor – ne soustředné kružnice po úsecích křivky
    const rings = new Set(q.view("top").ents!.flatMap((e) => (e.t === "arc" && !e.hidden && Math.hypot(...e.c) < 0.05 ? [e.r.toFixed(2)] : [])));
    expect([...rings].filter((r) => Number(r) > 41 && Number(r) < 109).length).toBeLessThanOrEqual(2);
  }, 240000);

  it("deska s vlnou: hladký obrys bez čar spojů, obrysové hrany pohledů zůstanou", async () => {
    const q = await sheet(['nový díl "Vlna"', "materiál ocel", "skica XY: spline 0 40 25 52 50 38 75 50 100 40; čára 100 40 100 0 0 0 0 40", "vysunout 12", "výkres A3 na šířku pohledy přední,horní,levý"]);
    expect(q.r.errors.map((e) => e.text)).toEqual([]);
    const upright = (k: string) => new Set(q.view(k).ents!.flatMap((e) => (e.t === "line" && !e.hidden && Math.abs(e.a[0] - e.b[0]) < 1e-3 ? [e.a[0].toFixed(1)] : [])));
    expect([...upright("front")].map(Number).sort((a, b) => a - b)).toEqual([0, 100]);
    expect(upright("left").size).toBe(3); // oba kraje a roh na konci křivky
    // značky středů oblouků křivky v půdorysu (osy značky promítání v razítku sem nepatří)
    const top = q.view("top");
    expect(q.res.polys.filter((p) => p.layer === "center" && p.pts.every(([x, y]) => x < top.px + top.w * top.s + 5 && y > top.py - 5))).toEqual([]);
  }, 240000);

  it("SVG a DXF listu s kótami vzniknou až při čtení a mají kóty", async () => {
    const q = await sheet(['nový díl "Kostka"', "kvádr 60 40 20", "výkres A3 na šířku pohledy přední,horní,levý"]);
    expect(Object.getOwnPropertyDescriptor(q.res, "dxf")!.get).toBeTypeOf("function");
    expect(q.res.dxf).toMatch(/\n60\n/);
    expect({ ...q.res }.svg).toContain(">60<");
    expect(q.res.svg).toBe(q.res.svg);
  }, 120000);
});
