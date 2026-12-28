/** Dokótování, kterému chybí pohled, průřez nebo má rozměr určený dvakrát; věnce modelovaných zubů; tečka v poznámce. */
import { beforeAll, describe, expect, it } from "vitest";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import { withAnnotations, type DrawingResult } from "../drawing";
import { annLabel } from "../drawing-marks";
import { recomputeGate } from "../drawing-recompute";
import { noteStyle, trimNoteDots } from "../drawing-notes-rules";
import type { DimReq } from "../dim-complete";
import type { PlacedView } from "../drawing";
import type { PartGeom } from "../drawing-dims-geom";
import { filledTwice } from "./fill-twice";
import { shaftCut } from "./shaft-cut";
import { clearHits } from "./clear-hits";
import { crossedCallouts, overlapsAll } from "../w26vykres/frame-gap";
import { testKit } from "../w26vykres/testkit";
import type { DrawingAnnotation } from "../types";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);

const SHEET = "na šířku pohledy přední,horní,iso řez XZ skryté ne osy ano tabulka děr ne";
async function sheet(lines: string[]) {
  const r = await run(lines);
  const doc = r.ws.present();
  if (!doc.drawings?.length) throw new Error(r.txt);
  const s = doc.drawings[0];
  const base = (await run.kernel.drawing(doc, sheetMeta(doc, s, 0), sheetOptions(s))) as DrawingResult;
  const res = withAnnotations(base, s.annotations);
  return { r, doc, s, res, all: s.annotations.map((a) => `${annLabel(res.views, a)} @${a.view}`), txt: r.txt };
}
/** úplné, bez překryvů a exportovatelné */
const clean = (q: Awaited<ReturnType<typeof sheet>>) => {
  expect(q.r.errors.map((e) => e.text)).toEqual([]);
  expect(q.txt).not.toMatch(/chybí:/);
  expect(q.txt).not.toMatch(/vynecháno:/);
  expect(overlapsAll(q.res)).toBe(0);
};
const at = (r: number, deg: number) => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];
const f = (x: number) => x.toFixed(5);

describe("dokótovat: co na listu chybí, si program přidá", () => {
  it("příruba hrdla z boku: přidá se pohled ve směru její osy a díry se popíšou v něm", async () => {
    const holes = Array.from({ length: 6 }, (_, i) => at(35, 60 * i + 30)).flatMap(([y, z]) => [`válec 9 30 v 90 ${f(y)} ${f(z + 50)} osa X odebrat`]);
    const q = await sheet(['nový díl "Těleso s hrdlem"', "materiál ocel", "kvádr 100 100 100 v -50 -50 0", "válec 50 60 v 40 0 50 osa X přidat", "válec 90 12 v 100 0 50 osa X přidat", "válec 30 80 v 50 0 50 osa X odebrat", ...holes, `výkres A2 ${SHEET}`, "výkres dokótovat", "výkres export pdf"]);
    clean(q);
    expect(q.txt).toMatch(/přidán pohled (pravý|levý)/);
    expect(q.all.filter((x) => /^6× Ø9 .*rovnoměrně.*@(right|left)$/.test(x))).toHaveLength(1);
    expect(q.all.find((x) => /^Ø70 /.test(x))).toMatch(/@(right|left)$/);
  });

  it("drážka pera na odvrácené straně hřídele: hloubka se okótuje ve vyneseném průřezu", async () => {
    const q = await sheet(['nový díl "Čep s drážkou"', "materiál ocel", "válec 60 40", "válec 40 100 v 0 0 40 přidat", "skica počátek 0 15 90 normála 0 1 0 osax 1 0 0: drážka 30 12 úhel 90", "vysunout 10 odebrat", `výkres A3 ${SHEET}`, "výkres dokótovat"]);
    expect(q.r.errors.map((e) => e.text)).toEqual([]);
    expect(q.txt).toMatch(/přidán vynesený průřez B–B osazením Ø40/);
    expect(q.all.filter((x) => /^35 .*@cut:B$/.test(x))).toHaveLength(1);
  });

  it("vynesený průřez jen pro drážku v hřídeli: ne skříní s dutinou, ne pro plochu vyčnívající z osazení", () => {
    const view = { key: "front", x0: -50, y0: 0, w: 100, h: 60, cam: { d: [0, -1, 0], x: [1, 0, 0] } } as unknown as PlacedView;
    const item = { id: "p", kind: "pos", status: "missing", label: "", axis: 0, point: [30, 0, 30], entity: { t: "plane" } } as unknown as DimReq;
    const cyl = (r: number, ext: boolean) => ({ p: [0, 0, 0], dir: [0, 0, 1], r, t0: 0, t1: 60, ext, sweep: 2 * Math.PI });
    const cut = (inner: number, half: number) =>
      shaftCut([item], { cyls: [cyl(50, true), ...(inner ? [cyl(inner, false)] : [])], planes: [{ n: [1, 0, 0], c: [30, 0, 30], box: [[30, -half, 20], [30, half, 40]] }] } as unknown as PartGeom, [view]);
    expect(cut(0, 10)?.d).toBe(100);
    expect(cut(20, 10)?.d).toBe(100); // hřídel s vrtáním: mezi dnem a dutinou je materiál
    expect(cut(45, 10)).toBeNull(); // skříň: dno leží v dutině
    expect(cut(0, 60)).toBeNull(); // plocha sahá přes površku ven
  });

  it("popis díry uprostřed velkého kotouče přeťatý kótou se odsune o kousek za obrysem, ne zpátky mezi kružnice", async () => {
    const steps = Array.from({ length: 20 }, (_, i) => `válec ${290 - 14 * i} 3 v 0 0 ${10 + 3 * i} přidat`);
    const q = await sheet(['nový díl "Kotouč"', "materiál ocel", "válec 300 10", ...steps, "výkres A1 měřítko 1:1 pohledy horní"]);
    const v = q.res.views.find((x) => x.key === "top")!;
    const anns = [
      { id: "d", type: "dim", kind: "vertical", view: "top", a: [0, -150], b: [0, 150], offset: -170 },
      { id: "c", type: "callout", view: "top", tip: [-5, 0], at: [-158, 20], lines: ["4× Ø10 skrz rovnoměrně"] },
    ] as unknown as DrawingAnnotation[];
    expect(v.s).toBe(1);
    expect(crossedCallouts(withAnnotations(q.res, anns))).toEqual(["c"]);
    const out = clearHits(q.res, anns);
    expect(overlapsAll(withAnnotations(q.res, out))).toBe(0);
  }, 120000);

  it("průchozí díra kroužku se sražením na obou ústích je „skrz“, slepá díra ne", async () => {
    const ring = await sheet(['nový díl "Kroužek"', "materiál ocel", "válec 90 20", "válec 50 20 odebrat", "srazit 1", `výkres A3 ${SHEET}`, "výkres dokótovat"]);
    expect(ring.all.filter((x) => /^Ø50 skrz @/.test(x))).toHaveLength(1);
    expect(ring.r.errors.map((e) => e.text)).toEqual([]);
    const cup = await sheet(['nový díl "Pouzdro"', "materiál ocel", "válec 90 30", "válec 50 20 v 0 0 10 odebrat", `výkres A3 ${SHEET}`, "výkres dokótovat"]);
    expect(cup.all.join()).not.toMatch(/Ø50 skrz/);
  }, 120000);

  it("dvě řady děr rovnoměrně na souřadnicově kótovaném pohledu nemají písmena skupin; volné díry je mají dál", async () => {
    const ring = (n: number, d: number, r: number) => Array.from({ length: n }, (_, i) => at(r, (360 / n) * i + 7)).map(([x, y]) => `díra ${d} skrz v ${f(x)} ${f(y)} 20`);
    const pads = ["kvádr 30 40 20 v 115 -20 0 přidat", "kvádr 20 34 20 v -132 -17 0 přidat", "kvádr 26 22 20 v -13 112 0 přidat"];
    const loose = ["díra 6 skrz v 138 9 20", "díra 6 skrz v 131 -11 20", "díra 5 skrz v -126 8 20", "díra 5 skrz v -127 -10 20"];
    const make = (more: string[]) => sheet(['nový díl "Příruba"', "materiál ocel", "válec 240 20", ...pads, ...ring(12, 10, 95), ...ring(6, 8, 50), ...more, `výkres A2 ${SHEET}`, "kótovat díry souřadnicově"]);
    const tags = (q: Awaited<ReturnType<typeof sheet>>) => q.s.annotations.flatMap((a) => (a.type === "callout" && a.tag ? [a.lines[0]] : []));
    const only = await make([]);
    expect(only.all.filter((x) => /rovnoměrně/.test(x))).toHaveLength(2);
    expect(tags(only)).toEqual([]);
    const both = await make(loose);
    expect(tags(both).some((x) => /rovnoměrně/.test(x))).toBe(false);
    expect(tags(both).length).toBeGreaterThan(1);
  }, 120000);

  it("náhradní popis pole děr zmizí, když Chytré kóty mají vlastní na jiné díře téže roztečné kružnice", () => {
    const hole = (x: number, y: number) => ({ t: "arc", c: [x, y], r: 5, a0: 0, da: 2 * Math.PI });
    const v = { key: "top", s: 1, x0: -60, y0: -60, w: 120, h: 120, cam: { d: [0, 0, 1], x: [1, 0, 0] }, ents: [hole(50, 0), hole(-50, 0), hole(0, 30)] } as unknown as PlacedView;
    const call = (id: string, tip: number[], line: string, more = {}) => ({ id, type: "callout", view: "top", tip, at: [70, 70], lines: [line], ...more }) as unknown as DrawingAnnotation;
    const pcd = call("p", [50, 0], "Ø100", { auto: "pcd:100", circle: { c: [0, 0], r: 50 } });
    const auto = call("g", [55, 0], "6× Ø10 ↧22 rovnoměrně", { auto: "hole:x" });
    const mine = new Set(["m"]);
    expect([...filledTwice([v], [call("m", [-55, 0], "6× Ø10 rovnoměrně"), auto, pcd], mine)]).toEqual(["m"]);
    expect([...filledTwice([v], [call("m", [0, 35], "6× Ø10 rovnoměrně"), auto, pcd], mine)]).toEqual([]); // jiná kružnice
    expect([...filledTwice([v], [call("m", [-55, 0], "4× Ø10 rovnoměrně"), auto, pcd], mine)]).toEqual([]); // jiný počet
  });

  it("věnec šablonovaných zubů: jeden popis s počtem, boky ani hřbety zubů se nekótují jednotlivě", async () => {
    const tooth = (x: number, w: number, z: number, top: number) => `skica YZ odsazení ${x}: čára -${w} ${z} ${w} ${z} 0.9 ${top} -0.9 ${top} uzavřít`;
    const q = await sheet(['nový díl "Ozubená spojka"', "materiál ocel", "skica XZ: čára 0 0 40 0 40 19.4 16 21 16 45 0 45 uzavřít", "rotovat", tooth(18, 1.75, 20.55, 22.02224), tooth(36, 3.5, 19.05, 23.55333), 'šablonovat "Skica 2" "Skica 3" přímkové přidat', "pole kruhové 32 osa Z", `výkres A3 ${SHEET}`, "výkres dokótovat"]);
    clean(q);
    expect(q.all.filter((x) => /^32× .*rovnoměrně/.test(x))).toHaveLength(1);
    expect(q.txt).not.toMatch(/nezkontrolováno|ručně/);
    expect(q.all.find((x) => /^32× /.test(x))).toMatch(/V 60° rovnoměrně/);
    // poloha konců zubu jen jednou – ne podruhé po otočení o 90°
    expect(q.s.annotations.filter((a) => a.type === "dim" && a.view === "top" && a.kind === "vertical")).toEqual([]);
  });
});

describe("rozměr určený dvakrát", () => {
  it("pravidelný šestihran: stačí rozměr přes plochy – bez úhlů, bez rozměru přes rohy a bez polohy souosého dříku", async () => {
    for (const [name, line] of [["hlava", "nhranol 6 24 10 v 0 0 -10 přidat"], ["vybrání", "nhranol 6 24 10 v 0 0 30 odebrat"]]) {
      const q = await sheet([`nový díl "Šestihran ${name}"`, "materiál ocel", `válec ${name === "hlava" ? 14 : 40} 40`, line, `výkres A3 ${SHEET}`, "výkres dokótovat"]);
      clean(q);
      const dims = q.s.annotations.filter((a) => a.type === "dim");
      expect(dims.filter((a) => a.type === "dim" && a.kind === "angle")).toEqual([]);
      expect(q.all.filter((x) => /^\(?(27,7|13,8|6,9)/.test(x))).toEqual([]);
      expect(q.all.filter((x) => /^24 @/.test(x))).toHaveLength(1);
    }
  });

  it("klín na desce určený úhlem 30° i délkami: jedna kóta jde do závorky a řetězec není uzavřený", async () => {
    const q = await sheet(['nový díl "Deska s klínem"', "materiál ocel", "válec 14 40", "kvádr 20 40 10 v -10 -20 -10 přidat", "skica XY odsazení -10: čára 10 -20 20 -2.6795 10 14.6410 uzavřít", "vysunout 10 přidat", "výkres A3 na šířku pohledy přední,horní,iso skryté ne osy ano tabulka děr ne", "výkres dokótovat", "výkres export pdf"]);
    clean(q);
    expect(q.txt).toMatch(/do závorky \(rozměr určují i jiné kóty/);
    expect(q.txt).not.toMatch(/uzavřený řetězec|uzavřené řetězce/);
    expect(q.all.filter((x) => /^\(.*\) @/.test(x)).length).toBeGreaterThan(0);
  });
});

describe("poznámka a zastaralost", () => {
  it("heslovitá poznámka s tečkou na konci se přijme bez tečky, věta zůstane odmítnutá", async () => {
    const q = await sheet(['nový díl "Podložka"', "materiál ocel", "válec 40 5", `výkres A4 ${SHEET}`, 'výkres poznámka "STUDIE | Rozměry v mm."']);
    expect(q.r.errors).toEqual([]);
    expect((q.s.meta as { note?: string }).note).toBe("STUDIE | Rozměry v mm");
    expect(q.txt).toMatch(/tečka na konci poznámky vynechána/);
    for (const x of ["Po obrobení díl očistit a pak ho odeslat zákazníkovi.", "Díl musí být čistý.", "Dodává firma s.r.o."]) expect(trimNoteDots(x)).toBe(x);
    expect(noteStyle("Díl musí být čistý.")).toBeTruthy();
  });

  it("rameno úhlové kóty přesahující hranu není změna modelu: export se neodmítne", async () => {
    const q = await sheet(['nový díl "Klín"', "materiál ocel", "skica XZ: čára 0 0 60 0 60 10 0 40 uzavřít", "vysunout 20", `výkres A3 ${SHEET}`]);
    const v = q.res.views.find((x) => x.key === "front")!;
    const ls = v.ents!.flatMap((e) => (e.t === "line" && !e.hidden ? [e] : []));
    const slope = ls.find((e) => Math.abs(e.a[0] - e.b[0]) > 50 && Math.abs(e.a[1] - e.b[1]) > 20)!;
    const base = ls.find((e) => Math.abs(e.a[0] - e.b[0]) > 50 && Math.abs(e.a[1] - e.b[1]) < 1e-6)!;
    const long = (e: { a: number[]; b: number[] }, k: number): [[number, number], [number, number]] => [[e.a[0] + (e.b[0] - e.a[0]) * k, e.a[1] + (e.b[1] - e.a[1]) * k], [e.b[0], e.b[1]]];
    const [a, b] = long(slope, 0.4);
    const [a2, b2] = long(base, 0.4);
    const ann = { id: "u1", view: "front", type: "dim", kind: "angle", a, b, a2, b2, ang: 0, offset: 15, by: "agent" } as unknown as DrawingAnnotation;
    expect(() => recomputeGate(q.doc, q.s, "List 1", q.res.views, [ann])).not.toThrow();
  });
});
