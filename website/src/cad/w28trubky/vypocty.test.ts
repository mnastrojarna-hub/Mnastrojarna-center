/** TR28-02, 03, 05 – ručně spočtené příklady, úmyslně špatné trubky, rozvin přečtený zpět z DXF, příkazy. */
import { describe, expect, it } from "vitest";
import { draftFromFile } from "../draft/io/files";
import type { DPolyline } from "../draft/model";
import { patternDxf, patternPages } from "../w27rozvin/draft";
import { box2, curvePoints } from "../w27rozvin/geom";
import { runReal, texts } from "../w26drobnosti/real-run";
import { benderOf, setAngle, wallAt } from "./bender";
import { checkTube, wallFactor } from "./check";
import { cutHeight } from "./ends";
import { parseLra, roundTrip, toLra, toXyz } from "./lra";
import { parsePath, pathText, tubePath } from "./path";
import { tubePattern } from "./pattern";
import { holeRows } from "./report";
import { tubeSpec } from "./spec";
import { bentTubeLine, parseTubeCmd } from "./text";

const S235 = { material: "ocel", materialName: "S235JR" };
const T = (d: Record<string, unknown> = {}) => tubeSpec({ outer: 30, inner: 26, radius: 90, path: "0 0 0; 0 0 300; 300 0 300", ...d });
const levels = (d: Record<string, unknown>) => checkTube(T(d), S235).findings.filter((x) => x.level !== "info").map((x) => `${x.level} ${x.id}`);

describe("TR28-02 XYZ ↔ LRA", () => {
  it("ručně: dva kolmé ohyby R60 – posuv 140 a 80, natočení 90°, konec 90", () => {
    const l = toLra(tubePath(parsePath("0 0 0; 0 0 200; 200 0 200; 200 150 200"), 60, 30));
    expect(l.rows.map((r) => [r.l, r.r, r.a, r.R].map((v) => Math.round(v * 1e6) / 1e6))).toEqual([[140, 0, 90, 60], [80, 90, 90, 60]]);
    expect(l.last).toBeCloseTo(90, 9);
    // opačná strana = −90, stejná strana (Z) = 180, stejný směr (U) = 0
    const r2 = (t: string) => toLra(tubePath(parsePath(t), 60, 30)).rows[1].r;
    expect(r2("0 0 0; 0 0 200; 200 0 200; 200 -150 200")).toBeCloseTo(-90, 9);
    expect(r2("0 0 0; 0 0 200; 200 0 200; 200 0 400")).toBeCloseTo(180, 9);
    expect(r2("0 0 0; 0 0 200; 200 0 200; 200 0 0")).toBeCloseTo(0, 9);
  });
  it("tam a zpět do 0,001 mm i pro šikmé prostorové dráhy a různé poloměry", () => {
    let seed = 7;
    const rnd = (a: number, b: number) => a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a);
    let n = 0;
    for (let k = 0; k < 400; k++) {
      const pts = [{ p: [0, 0, 0] as [number, number, number] }, ...Array.from({ length: 5 }, () => ({ p: [rnd(-900, 900), rnd(-900, 900), rnd(-900, 900)] as [number, number, number], r: rnd(30, 90) }))];
      try {
        tubePath(pts, 60, 20);
      } catch {
        continue; // náhodná dráha se nevejde
      }
      n++;
      expect(roundTrip(pts, 60, 20)).toBeLessThan(1e-3);
    }
    expect(n).toBeGreaterThan(200);
  });
  it("U-ohyb 180° je jeden ohyb a z tabulky se vrátí", () => {
    const p = tubePath(toXyz(parseLra("100 0 180; 100", 60)), 60, 30);
    const l = toLra(p);
    expect(l.rows).toHaveLength(1);
    expect(l.rows[0].a).toBeCloseTo(180, 9);
    expect(p.length).toBeCloseTo(200 + 60 * Math.PI, 9);
  });
  it("rozvinutá délka, přídavky a prodloužení ručně", () => {
    const b = benderOf(T({ allowA: 50, allowB: 40, stretch: 2 }), S235);
    const arc = (90 * Math.PI) / 2;
    expect(b.axis).toBeCloseTo(210 + 210 + arc, 9);
    expect(b.blank).toBeCloseTo(420 + arc * 0.98 + 90, 9);
    expect(b.feed.rows[0].l).toBeCloseTo(260, 9);
    expect(b.feed.last).toBeCloseTo(250, 9);
  });
  it("odpružení: teorie Ø30×2 S235 R90 → 90,83°; vlastní zkouška má přednost", () => {
    expect(setAngle(benderOf(T(), S235).spring, { a: 90, R: 90 })).toBeCloseTo(90 / (1 - (90 * 4 * 235) / (Math.PI * 210000 * 14)), 9);
    expect(setAngle(benderOf(T(), S235).spring, { a: 90, R: 90 })).toBeCloseTo(90.83, 2);
    expect(benderOf(T(), { material: "ocel" }).spring.by).toBe("none");
    const one = benderOf(T({ sbTest: "90 87" }), S235).spring;
    expect(one.by).toBe("test");
    expect(setAngle(one, { a: 45, R: 90 })).toBeCloseTo((45 * 90) / 87, 9);
    // dvě zkoušky = přímka: naměřeno 43 a 88 při nastavení 45 a 91 → k = 46/45, c = 45 − 43·46/45
    expect(setAngle(benderOf(T({ sbTest: "45 43; 91 88" }), S235).spring, { a: 88, R: 90 })).toBeCloseTo(91, 9);
    expect(() => T({ sbTest: "87 90" })).toThrow(/nastavený a naměřený/);
  });
});

describe("TR28-03 vyrobitelnost", () => {
  it("dobrá trubka nemá nález", () => expect(levels({})).toEqual([]));
  it.each([
    ["poloměr pod 3 D", { radius: 60 }, "warn radius"],
    ["poloměr pod 1,5 D", { radius: 40 }, "bad radius"],
    ["málo místa mezi ohyby", { path: "0 0 0; 0 0 300; 200 0 300; 200 0 0" }, "bad straight"],
    ["krátký začátek", { path: "0 0 0; 0 0 120; 300 0 120" }, "warn clamp"],
    ["krátký konec", { path: "0 0 0; 0 0 300; 100 0 300" }, "warn clamp"],
    ["tyč 500", { stock: 500 }, "bad stock"],
    ["ztenčení", { tMin: 1.8 }, "bad thin"],
    ["naměřená ovalita", { ovTest: 9 }, "bad oval"],
    ["díra v ohybu", { holes: "8 260 0" }, "warn hole"],
    ["sedlo do ohybu", { bEnd: "cope", bD: 60, bAx: 30, path: "0 0 0; 0 0 300; 120 0 300" }, "bad end"],
    ["narazí do sebe", { path: "0 0 0; 0 0 600; 600 0 600; 600 0 200; -300 0 200", radius: 90 }, "bad self"],
  ])("%s", (_n, d, want) => {
    expect(levels(d)).toContain(want);
    for (const g of checkTube(T(d), S235).findings) expect([g.what, g.why, g.fix, g.src].every((s) => s.length > 3)).toBe(true);
  });
  it("hranatý průřez přes roh se pozná, na plocho ne", () => {
    const sq = { shape: "square", w: 30, t: 2 };
    expect(levels({ ...sq, path: "0 0 0; 0 0 400; 400 0 400; 700 300 400" })).toEqual([]);
    expect(levels({ ...sq, path: "0 0 0; 0 0 400; 400 0 400; 700 300 700" })).toContain("bad skew");
    expect(levels({ ...sq, roll: 45 })).toContain("bad skew");
  });
  it("kolize s ohýbačkou: konec mířící dolů narazí do podlahy, dost vysoká osa projde; bez údajů se přizná", () => {
    const p = "0 0 0; 1000 0 0; 1000 400 0; 1000 400 -400";
    expect(levels({ path: p, floor: 300 })).toContain("bad machine");
    expect(levels({ path: p, floor: 1600 })).not.toContain("bad machine");
    expect(levels({ path: "0 0 0; 900 0 0; 900 400 0; 0 400 0", bed: 450 })).toContain("bad machine");
    // ramena U jsou 400 mm od sebe, úzký stroj se mezi ně vejde
    expect(levels({ path: "0 0 0; 900 0 0; 900 400 0; 0 400 0", bed: 200 })).not.toContain("bad machine");
    expect(checkTube(T(), S235).findings.some((g) => g.id === "machine" && g.level === "info")).toBe(true);
  });
  it("odhad stěny a doporučené zesílení podle tabulky", () => {
    const w = wallAt(30, 2, 90);
    expect(w.out).toBeCloseTo(2 / (1 + 1 / 6), 12);
    expect(w.in).toBeCloseTo(2.4, 12);
    expect([wallFactor(3), wallFactor(3.5), wallFactor(5), wallFactor(8), wallFactor(2)].map((v) => v && Math.round(v * 1e4) / 1e4)).toEqual([1.25, 1.195, 1.08, 1.06, null]);
  });
});

describe("TR28-05 rozvin", () => {
  it("sedlo Ø30 na Ø48 kolmo ručně: hloubka 24 na stranách a √(24²−15²) napříč", () => {
    const f = cutHeight(T({ path: "0 0 0; 0 0 200", bEnd: "cope", bD: 48 }).ends.b)!;
    expect(f(0, 15)).toBeCloseTo(-24, 9);
    expect(f(15, 0)).toBeCloseTo(-Math.sqrt(24 * 24 - 225), 9);
    expect(() => tubePattern(T({ path: "0 0 0; 0 0 200", bEnd: "cope", bD: 48, bOff: 12 }), "x")).toThrow(/přečnívá.* o 3 mm/);
  });
  it("DXF se přečte zpět: obvod 1:1, hrana řezu na vzorci do 0,01 mm, díry i ohyby", async () => {
    const spec = T({ bEnd: "cope", bD: 48, bAx: 60, bOff: 3, aEnd: "miter", aAng: 30, holes: "10 100 90; 8 150 0 skrz" });
    const pt = tubePattern(spec, "Vzpěra");
    expect(pt.parts[0].info.join()).toMatch(/leží 270° od rysky 1/);
    const { data, warnings } = await patternDxf(pt);
    expect(warnings).toEqual([]);
    const cut = draftFromFile("r.dxf", data).model.entities.filter((e): e is DPolyline => e.type === "polyline" && e.layer === "OBRYS");
    expect(cut).toHaveLength(4);
    const p = cut[0].pts;
    const [lo, hi] = box2(p);
    expect(hi[0] - lo[0]).toBeCloseTo(30 * Math.PI, 3);
    // nejdelší osová přímka: posun výkresu podle levého okraje; horní hrana = délka osy + výška řezu
    const f = cutHeight(spec.ends.b)!;
    const want = pt.parts[0].cut.pts;
    const [w0] = box2(want);
    const top = want.filter((q) => q[1] > 300);
    expect(top.length).toBeGreaterThan(300);
    let worst = 0;
    top.forEach((q) => {
      const back = p.reduce((a, b) => (Math.hypot(b[0] - lo[0] - q[0] + w0[0], b[1] - lo[1] - q[1] + w0[1]) < Math.hypot(a[0] - lo[0] - q[0] + w0[0], a[1] - lo[1] - q[1] + w0[1]) ? b : a));
      // stočit zpět na trubku: 0 = ven z ohybu, dál proti směru
      const phi = (back[0] - lo[0] + w0[0]) / 15 + (270 * Math.PI) / 180;
      worst = Math.max(worst, Math.abs(back[1] - lo[1] + w0[1] - (spec.path.length + f(-15 * Math.sin(phi), 15 * Math.cos(phi)))));
    });
    expect(worst).toBeLessThan(0.01);
    const h = box2(cut[1].pts);
    expect(h[1][1] - h[0][1]).toBeCloseTo(10, 3);
    expect(h[1][0] - h[0][0]).toBeCloseTo(2 * 15 * Math.asin(5 / 15), 2);
  });
  it("šablona na papír je 1:1 a říká, kam patří; hranatá trubka má obvod po stěnách", () => {
    const pt = tubePattern(T({ path: "0 0 0; 0 0 200", bEnd: "cope", bD: 48 }), "x", "ends");
    expect(pt.parts.map((p) => p.name)).toEqual(["Šablona – konec"]);
    expect(pt.parts[0].info.join()).toMatch(/od nejdelší špičky/);
    for (const p of patternPages(pt, "A4").slice(1)) expect(p.scale).toBeCloseTo(1, 9);
    const sq = tubePattern(T({ shape: "rect", w: 40, h: 20, t: 2, path: "0 0 0; 0 0 200", bEnd: "miter", bAng: 45 }), "x");
    const b = box2(curvePoints(sq.parts[0].cut, 0.01));
    expect(b[1][0] - b[0][0]).toBeCloseTo(120, 9);
    expect(b[1][1] - b[0][1]).toBeCloseTo(210, 6);
  });
  it("díra v ohybu: poloha po ohnutí ručně (střed oblouku, vnější strana)", () => {
    const h = holeRows(T({ holes: `8 ${210 + (90 * Math.PI) / 4} 0` }))[0];
    // střed ohybu [90, 0, 210], vnější povrch 105 mm pod 45°
    expect(h.bend).toBe(1);
    [90 - 105 * Math.SQRT1_2, 0, 210 + 105 * Math.SQRT1_2].forEach((v, i) => expect(h.p[i]).toBeCloseTo(v, 6));
  });
});

describe("TR28-10 příkazy", () => {
  const BODY = "body 0 0 0; 0 0 200";
  it.each([
    [`trubka ohýbaná čtverec 30 2 r 90 ${BODY} konec šikmo 45 natočení 90`, `bent-tube square 30 2 r 90 points 0 0 0; 0 0 200 end miter 45 rotate 90`, `biegerohr quadrat 30 2 r 90 punkte 0 0 0; 0 0 200 ende schräg 45 drehung 90`, 'prvek tube.bent shape=square w=30 t=2 radius=90 path="0 0 0; 0 0 200" bEnd=miter bAng=45 bRot=90'],
    [`trubka ohýbaná obdélník 40 20 2 roh 3 r 90 ${BODY} začátek sedlo 60 pod 45 posun 5 mezera 1 odebrat název "Vzpěra 1"`, `bent-tube rect 40 20 2 corner 3 r 90 points 0 0 0; 0 0 200 start cope 60 angle 45 offset 5 gap 1 cut name "Vzpěra 1"`, `biegerohr rechteck 40 20 2 ecke 3 r 90 punkte 0 0 0; 0 0 200 anfang sattel 60 winkel 45 versatz 5 spalt 1 abziehen name "Vzpěra 1"`, 'prvek tube.bent shape=rect w=40 h=20 t=2 rc=3 radius=90 path="0 0 0; 0 0 200" aEnd=cope aD=60 aAx=45 aOff=5 aGap=1 mode=cut název="Vzpěra 1"'],
    [`trubka ohýbaná 30 26 r 90 dráha "Skica 2" konec víčko 3 díry 10 120 90; 8 300 0 skrz stock=3000`, `bent-tube 30 26 r 90 path "Skica 2" end cap 3 holes 10 120 90; 8 300 0 through stock=3000`, `biegerohr 30 26 r 90 bahn "Skica 2" ende deckel 3 bohrungen 10 120 90; 8 300 0 durch stock=3000`, 'prvek tube.bent outer=30 inner=26 radius=90 pathId="Skica 2" bEnd=cap bT=3 holes="10 120 90; 8 300 0 skrz" stock=3000'],
  ])("%s", (cs, en, de, want) => {
    for (const l of [cs, en, de]) expect(bentTubeLine(l), l).toBe(want);
  });
  it("tabulka ohybů dá stejnou trubku jako body", () => {
    const p = /path="([^"]*)"/.exec(bentTubeLine("trubka ohýbaná 30 26 r 60 lra 140 0 90; 80 90 90; 90")!)![1];
    expect(tubePath(parsePath(p), 60, 30).length).toBeCloseTo(140 + 80 + 90 + 60 * Math.PI, 4);
  });
  it("špatný zápis řekne, co chybí", () => {
    expect(() => bentTubeLine(`trubka ohýbaná 30 26 r 90 ${BODY} konec kulatě`)).toThrow(/neznámý konec „kulatě“/);
    expect(() => bentTubeLine(`trubka ohýbaná 30 26 ${BODY}`)).toThrow(/chybí poloměr ohybu/);
    expect(() => bentTubeLine(`trubka ohýbaná 30 26 r 90 ${BODY} konec sedlo`)).toThrow(/chybí rozměr konce/);
    expect(parseTubeCmd("trubka 30 26 50")).toBeNull();
    expect(parseTubeCmd('tube develop dxf end "A 1"')).toEqual({ op: "tube", what: "pattern", paper: "A4", format: "dxf", which: "b", name: "A 1" });
    expect(() => parseTubeCmd("trubka stav něco")).toThrow(/nerozumím „něco“/);
  });
  it("v jádře: stav, kontrola, csv, rozvin a úprava parametru", async () => {
    const r = await runReal(`nový díl "Vzpěra"
trubka ohýbaná 30 26 r 90 body 0 0 0; 0 0 300; 300 0 300 konec sedlo 48 pod 90
materiál S235JR
trubka stav
trubka kontrola
trubka csv
trubka rozvin dxf
trubka rozvin pdf
upravit "Ohýbaná trubka" radius=40
trubka kontrola
skica XZ: úsečka 0 0 0 300; úsečka 0 300 300 300
trubka ohýbaná čtverec 30 2 r 90 dráha "Skica 1" nové
stav`);
    const all = r.entries.map((e, i) => `${texts(r)[i]} ${e.detail ?? ""}`).join("\n");
    expect(all).toMatch(/rozvinutá délka 542,64 mm/);
    expect(all).toMatch(/nastavit 90,83°/);
    expect(all).toMatch(/v zadaných mezích jde ohnout/);
    expect(all).toMatch(/_ohyby\.csv/);
    expect(all).toMatch(/R40 je jen 1,33× rozměr trubky/);
    expect(r.entries.filter((e) => e.level === "error"), all).toEqual([]);
  }, 120000);
  it("ohyb se společným poloměrem si z tabulky vlastní nebere", () => {
    expect(pathText(toXyz(parseLra("210 0 90; 100 90 90 r40; 60", 90), undefined, 90))).toMatch(/^[^r]*; [^r;]*; [^;]* r40; [^r]*$/);
  });
  it("vzory z nápovědy cs / en / de jsou totéž zadání", () => {
    const cs = bentTubeLine("trubka ohýbaná 30 26 r 90 body 0 0 0; 0 0 300; 300 0 300 konec sedlo 60 pod 80 díry 8 100 90 skrz");
    expect(cs).toMatch(/bEnd=cope/);
    expect(bentTubeLine("bent tube 30 26 r 90 points 0 0 0; 0 0 300; 300 0 300 end cope 60 at 80 holes 8 100 90 through")).toBe(cs);
    expect(bentTubeLine("gebogenes rohr 30 26 r 90 punkte 0 0 0; 0 0 300; 300 0 300 ende sattel 60 unter 80 bohrungen 8 100 90 durch")).toBe(cs);
  });
});
