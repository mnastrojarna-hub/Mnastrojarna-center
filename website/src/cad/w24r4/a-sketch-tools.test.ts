/**
 * Vlna 24, kolo 4, stopa a – textové příkazy ručních nástrojů skici (mapa rozhraní SK-*).
 * Každý test nese id řádku. Geometrie textu se porovnává se SPOLEČNÝM jádrem, které volá skicář při kliknutí
 * (sketch-ops.ts, sketch-tools.ts, sketch-kbd.ts) – text a klik musí dát tutéž entitu.
 */
import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { parseSketchToolLine, parseSnapCommand, resolvePt, imageSize, TOOL_WORDS, SNAP_OSNAP, type SnapMode } from "../agent-sketch-tools";
import { arcFromCenter, circleFrom2, cornerEdit, measurePicks, rectFrom3, slotArcEntities, tangentArc } from "../sketch-tools";
import { circleFrom3 } from "../sketch";
import { circularPattern, linearPattern, trim, xfMirror, transformEntity, explode } from "../sketch-ops";
import { analyzeSketch } from "../sketch-solver";
import { commands } from "../draft/commands";
import "../draft";
import { runText, sketchOf, type Sk } from "./a-helpers";
import type { SketchEntity } from "../types";

const near = (a: number[], b: number[], eps = 1e-6) => a.every((v, i) => Math.abs(v - b[i]) < eps);
const geom = (e: SketchEntity) => {
  const { id: _id, ...rest } = e as SketchEntity & { id: string };
  void _id;
  return JSON.parse(JSON.stringify(rest, (_k, v) => (typeof v === "number" ? Math.round(v * 1e4) / 1e4 + 0 : v)));
};
const ok = async (text: string) => {
  const r = await runText(text);
  expect(r.errors).toEqual([]);
  return { ...r, sk: sketchOf(r.doc) as Sk };
};
const ent = (sk: Sk, id: string) => sk.entities.find((e) => e.id === id)!;

describe("tvorba jako ruční nástroje: kružnice / obdélník body, oblouk středem, tečný oblouk, drážka obloukem", () => {
  it("SK-010 Kružnice 3 body: kružnice body x1 y1 x2 y2 x3 y3 = circleFrom3 skicáře", async () => {
    const { sk, log } = await ok("skica XY: kružnice body 0 0 20 0 10 10");
    const c = circleFrom3([0, 0], [20, 0], [10, 10])!;
    const e = sk.entities[0];
    expect(e.type).toBe("circle");
    if (e.type !== "circle") return;
    expect(near([e.cx, e.cy, e.r], [c.c[0], c.c[1], c.r])).toBe(true);
    expect(near([e.cx, e.cy, e.r], [10, 0, 10])).toBe(true);
    expect(log[0]).toContain("e1");
    // EN / DE a počet bodů před slovem
    expect((await ok("skica XY: circle 3 points 0 0 20 0 10 10")).sk.entities[0]).toMatchObject({ type: "circle", r: 10 });
    expect((await ok("skica XY: kreis punkte 0 0 20 0 10 10")).sk.entities[0]).toMatchObject({ type: "circle", cx: 10 });
    // body v přímce = chyba řádku, ne tichá náhrada
    expect((await runText("skica XY: kružnice body 0 0 10 0 20 0")).errors.join()).toMatch(/přímce/);
  });
  it("SK-018 Kružnice 2 body: kružnice body x1 y1 x2 y2 (průměr) = circleFrom2", async () => {
    const { sk } = await ok("skica XY: kružnice 2 body 0 0 20 0");
    expect(geom(sk.entities[0])).toEqual(geom(circleFrom2([0, 0], [20, 0])!));
    expect(sk.entities[0]).toMatchObject({ type: "circle", cx: 10, cy: 0, r: 10 });
  });
  it("SK-017 Obdélník 3 body: obdélník body p1 p2 p3 = rectFrom3 (i natočený)", async () => {
    const { sk } = await ok("skica XY: obdélník body 0 0 40 0 10 20\nobdélník body 0 0 30 30 0 30");
    expect(geom(sk.entities[0])).toEqual(geom(rectFrom3([0, 0], [40, 0], [10, 20])!));
    expect(sk.entities[0]).toMatchObject({ type: "rect", cx: 20, cy: 10, w: 40, h: 20, angle: 0 });
    expect(sk.entities[1]).toMatchObject({ type: "rect", angle: 45 });
    expect((await runText("skica XY: obdélník body 0 0 40 0 20 0")).errors.join()).toMatch(/třetí mimo/);
  });
  it("SK-012 Oblouk středem: oblouk středem cx cy x1 y1 x2 y2 = arcFromCenter (proti směru hodin)", async () => {
    const { sk } = await ok("skica XY: oblouk středem 0 0 10 0 0 25");
    expect(geom(sk.entities[0])).toEqual(geom(arcFromCenter([0, 0], [10, 0], [0, 25])!));
    const e = sk.entities[0];
    if (e.type !== "arc") throw new Error("oblouk");
    expect(near(e.a, [10, 0])).toBe(true);
    expect(near(e.c, [0, 10])).toBe(true); // konec na poloměru začátku ve směru bodu
    expect((await ok("skica XY: arc center 0 0 10 0 0 10")).sk.entities[0].type).toBe("arc");
  });
  it("SK-013 Tečný oblouk: oblouk tečně e1.b x y = tangentArc + vazby Totožnost a Tečně (bez přeurčení)", async () => {
    const { sk, log } = await ok("skica XY: úsečka 0 0 20 0\noblouk tečně e1.b 30 10");
    const arc = ent(sk, "e2");
    const ref = tangentArc([{ id: "e1", type: "line", a: [0, 0], b: [20, 0] }], { e: "e1", k: "b" }, [20, 0], [30, 10])!;
    expect(geom(arc)).toEqual(geom(ref));
    expect(sk.constraints?.map((c) => c.type).sort()).toEqual(["coincident", "tangent"]);
    expect(analyzeSketch(sk.entities, sk.constraints, sk.dims).redundant).toEqual([]);
    expect(log.join("\n")).toMatch(/tečný oblouk e2/);
    // z oblouku, bez vazeb, chybný začátek
    expect((await ok("skica XY: oblouk 0 0 10 10 20 0\noblouk tečně e1.c 40 0 bez vazeb")).sk.constraints ?? []).toEqual([]);
    expect((await runText("skica XY: kružnice 10\noblouk tečně e1.střed 5 5")).errors.join()).toMatch(/konci úsečky/);
  });
  it("SK-019 Drážka obloukem: R20, šířka 8, 90° (scénář 4. 12.) – textem i jádrem bez přeurčení (QA3-B30)", async () => {
    const { sk } = await ok("skica XY: bod 0 0\ndrážka oblouk 0 0 20 0 0 20 šířka 8");
    const ref = slotArcEntities([0, 0], [20, 0], [0, 20], 8)!;
    expect(sk.entities.slice(1).map(geom)).toEqual(ref.entities.map(geom));
    const an = analyzeSketch(sk.entities, sk.constraints, sk.dims);
    expect(an.redundant).toEqual([]);
    expect(an.conflicts).toEqual([]);
    expect(an.status).toBe("under");
    // střed odkazem na bod: + Totožnost středu (jako klik se zapnutými AV), stále bez přeurčení
    const r2 = await ok("skica XY: bod 0 0\ndrážka oblouk e1.p 20 0 0 20 šířka 8");
    expect(r2.sk.constraints?.filter((c) => c.type === "coincident" && c.refs.some((x) => x.e === "e1")).length).toBe(1);
    expect(analyzeSketch(r2.sk.entities, r2.sk.constraints, r2.sk.dims).redundant).toEqual([]);
    expect((await runText("skica XY: bod 0 0\ndrážka oblouk 0 0 5 0 0 5 šířka 12")).errors.join()).toMatch(/menší než dvojnásobek/);
  });
});

describe("úpravy: oříznout, prodloužit, rozdělit, roh, přesun, kopie, otočení, zrcadlení, měřítko, pole, rozložit", () => {
  const cross = "skica XY: úsečka 0 0 50 0; úsečka 25 -10 25 20";
  it("SK-034 Oříznout: oříznout e2 u x y = trim skicáře; bez bodu jen entita bez průsečíků", async () => {
    const { sk, log } = await ok(`${cross}\noříznout e2 u 25 -5`);
    const before: SketchEntity[] = [
      { id: "e1", type: "line", a: [0, 0], b: [50, 0] },
      { id: "e2", type: "line", a: [25, -10], b: [25, 20] },
    ];
    const ref = trim(before, "e2", [25, -5])!;
    expect(sk.entities.map(geom)).toEqual(ref.map(geom));
    expect(geom(ent(sk, "e3"))).toMatchObject({ type: "line", a: [25, 0], b: [25, 20] });
    expect(sk.entities.some((e) => e.id === "e2")).toBe(false); // id oříznuté entity se znovu nepoužije
    expect(log.join()).toMatch(/oříznuto e2 u \[25; -5\]: zbylé úseky e3/);
    expect((await runText(`${cross}\noříznout e2`)).errors.join()).toMatch(/zadejte bod úseku/);
    const solo = await ok("skica XY: úsečka 0 0 10 0; kružnice 4 v 30 0\ntrim e1");
    expect(solo.sk.entities.map((e) => e.id)).toEqual(["e2"]);
    expect((await ok(`${cross}\nstutzen e2 bei 25 15`)).sk.entities.length).toBe(2);
  });
  it("SK-036 Prodloužit: prodloužit e1.b k nejbližší entitě (= extend skicáře)", async () => {
    const base = "skica XY: úsečka 0 0 10 0; úsečka 30 -10 30 10";
    expect(ent((await ok(`${base}\nprodloužit e1.b`)).sk, "e1")).toMatchObject({ a: [0, 0], b: [30, 0] });
    expect(ent((await ok(`${base}\nextend e1 at 9 0`)).sk, "e1")).toMatchObject({ b: [30, 0] });
    expect((await runText(`${base}\nprodloužit e1.a`)).errors.join()).toMatch(/nelze k ničemu prodloužit/);
  });
  it("SK-037 Rozdělit: úsečka v bodě, kružnice dvěma body (splitAt / splitCircle)", async () => {
    const r = await ok("skica XY: úsečka 0 0 40 0\nrozdělit e1 v 10 0");
    expect(r.sk.entities.map((e) => (e.type === "line" ? [e.a, e.b] : null))).toEqual([
      [
        [0, 0],
        [10, 0],
      ],
      [
        [10, 0],
        [40, 0],
      ],
    ]);
    const c = await ok("skica XY: kružnice 20\nsplit e1 at 10 0 -10 0");
    expect(c.sk.entities.map((e) => e.type)).toEqual(["arc", "arc"]);
    expect((await runText("skica XY: úsečka 0 0 40 0\nrozdělit e1 v 0 0")).errors.join()).toMatch(/uvnitř křivky/);
  });
  it("SK-040 Srazit roh (a Zaoblit roh): stejné entity a vazby rohu jako skicář (cornerEdit)", async () => {
    const corner = "skica XY: úsečka 0 0 40 0; úsečka 40 0 40 30";
    const lines: SketchEntity[] = [
      { id: "e1", type: "line", a: [0, 0], b: [40, 0] },
      { id: "e2", type: "line", a: [40, 0], b: [40, 30] },
    ];
    const ch = await ok(`${corner}\nsrazit roh e1 e2 5`);
    const ref = cornerEdit(lines, [], "e1", "e2", "chamfer", 5, true)!;
    expect(ch.sk.entities.map(geom)).toEqual(ref.entities.map(geom));
    expect(ent(ch.sk, "e3")).toMatchObject({ type: "line", a: [35, 0], b: [40, 5] });
    expect(ch.sk.constraints?.map((c) => c.type)).toEqual(["coincident", "coincident"]);
    expect(ent((await ok(`${corner}\nchamfer corner e1 e2 5 8`)).sk, "e3")).toMatchObject({ a: [35, 0], b: [40, 8] });
    const fi = await ok(`${corner}\nzaoblit roh e1 e2 5`);
    expect(ent(fi.sk, "e3").type).toBe("arc");
    expect(fi.sk.constraints?.map((c) => c.type).sort()).toEqual(["coincident", "coincident", "tangent", "tangent"]);
    expect(analyzeSketch(fi.sk.entities, fi.sk.constraints, fi.sk.dims).redundant).toEqual([]);
    expect((await ok(`${corner}\nabrunden ecke e1 e2 5 bez vazeb`)).sk.constraints ?? []).toEqual([]);
    expect((await runText(`${corner}\nsrazit roh e1 e2 50`)).errors.join()).toMatch(/nelze upravit/);
    // 3D zaoblení hran zůstává 3D příkazem (bez id entity skici)
    expect(parseSketchToolLine("zaoblit 2 hrany svislé")).toBeNull();
  });
  it("SK-041 Přesunout: o dx dy · z bodu do bodu (i odkazem); přesun prvku v historii zůstává", async () => {
    expect(ent((await ok("skica XY: úsečka 0 0 10 0\npřesunout e1 o 5 -2")).sk, "e1")).toMatchObject({ a: [5, -2], b: [15, -2] });
    expect(ent((await ok("skica XY: úsečka 0 0 10 0; bod 50 50\nmove e1 from e1.b to e2.p")).sk, "e1")).toMatchObject({ a: [40, 50], b: [50, 50] });
    expect(parseSketchToolLine("přesunout e1 nahoru")).toBeNull(); // = přesun prvku v historii (agent-edit.ts)
    expect(parseAgentText('přesunout "Díra 1" před "Vysunutí 1"').ops[0]).toMatchObject({ k: "edit", cmd: { kind: "move" } });
  });
  it("SK-042 Kopírovat: kopírovat e1 o dx dy [počet N] – nové entity, originál zůstane", async () => {
    const { sk, log } = await ok("skica XY: kružnice 4 v 0 0\nkopírovat e1 o 10 0 počet 3");
    expect(sk.entities.map((e) => (e.type === "circle" ? e.cx : null))).toEqual([0, 10, 20, 30]);
    expect(log.join()).toMatch(/zkopírováno e1 o \[10; 0\] \(3×\) → e2, e3, e4/);
    expect((await ok("skica XY: kružnice 4 v 0 0\ncopy e1 from 0 0 to 5 5")).sk.entities.length).toBe(2);
  });
  it("SK-043 Otočit: otočit e1 o úhel kolem x y (xfRotate); bez středu počátek, ohlášený", async () => {
    const r = await ok("skica XY: úsečka 10 0 20 0\notočit e1 o 90 kolem 10 0");
    const e = ent(r.sk, "e1");
    if (e.type !== "line") throw new Error("úsečka");
    expect(near([...e.a, ...e.b], [10, 0, 10, 10])).toBe(true);
    const o = await ok("skica XY: úsečka 10 0 20 0\ndrehen e1 um 180");
    expect(o.log.join()).toMatch(/počátek – střed nezadán/);
    const f = ent(o.sk, "e1");
    if (f.type === "line") expect(near(f.b, [-20, 0])).toBe(true);
  });
  it("SK-044 Zrcadlit: zrcadlené kopie podle úsečky, dvou bodů nebo osy X / Y (jako nástroj Zrcadlit)", async () => {
    const r = await ok("skica XY: kružnice 4 v 10 5; úsečka 0 -10 0 10\nzrcadlit e1 osa e2");
    const ref = transformEntity(ent(r.sk, "e1"), xfMirror([0, -10], [0, 10]), true);
    expect(geom(ent(r.sk, "e3"))).toEqual(geom(ref));
    expect(ent(r.sk, "e3")).toMatchObject({ cx: -10, cy: 5 });
    expect(ent((await ok("skica XY: kružnice 4 v 10 5\nmirror e1 axis X")).sk, "e2")).toMatchObject({ cx: 10, cy: -5 });
    expect(ent((await ok("skica XY: kružnice 4 v 10 5\nspiegeln e1 achse 0 0 1 1")).sk, "e2")).toMatchObject({ cx: 5, cy: 10 });
  });
  it("SK-045 Změnit měřítko: měřítko e1 k [kolem x y] · změnit měřítko …", async () => {
    expect(ent((await ok("skica XY: kružnice 10 v 10 0\nměřítko e1 2 kolem 0 0")).sk, "e1")).toMatchObject({ cx: 20, r: 10 });
    expect(ent((await ok("skica XY: kružnice 10 v 10 0\nzměnit měřítko e1 0,5 kolem 10 0")).sk, "e1")).toMatchObject({ cx: 10, r: 2.5 });
    expect((await runText("skica XY: kružnice 10\nscale e1 -2")).errors.join()).toMatch(/kladné/);
  });
  it("SK-046 Lineární pole: pole e1 N krok dx dy [N2 krok …] = linearPattern (N včetně originálu)", async () => {
    const r = await ok("skica XY: kružnice 4 v 0 0\npole e1 3 krok 10 0 2 krok 0 10");
    expect(r.sk.entities.length).toBe(6);
    const ref = linearPattern([{ id: "e1", type: "circle", cx: 0, cy: 0, r: 2 }], [10, 0], 3, [0, 10], 2);
    expect(r.sk.entities.slice(1).map(geom)).toEqual(ref.map(geom));
    expect((await ok("skica XY: kružnice 4\npattern e1 4 step 5 0")).sk.entities.length).toBe(4);
  });
  it("SK-047 Kruhové pole: pole e1 kruhové N [úhel A] [kolem x y] = circularPattern (QA3-U27 rozsah)", async () => {
    const r = await ok("skica XY: kružnice 4 v 20 0\npole e1 kruhové 4 kolem 0 0");
    const ref = circularPattern([{ id: "e1", type: "circle", cx: 20, cy: 0, r: 2 }], [0, 0], 4, 360);
    expect(r.sk.entities.slice(1).map(geom)).toEqual(ref.map(geom));
    expect(ent(r.sk, "e2")).toMatchObject({ cx: 0, cy: 20 });
    const a = await ok("skica XY: kružnice 4 v 20 0\narraypolar e1 3 úhel 90");
    expect(ent(a.sk, "e3")).toMatchObject({ cx: 0, cy: 20 }); // první–poslední kus = 90°
    expect((await runText("skica XY: kružnice 4 v 20 0\npole e1 kruhové 1")).errors.join()).toMatch(/aspoň 2/);
    expect(parseSketchToolLine("pole kruhové 6 osa Z")).toBeNull(); // pole prvku (3D)
  });
  it("SK-048 Rozložit: obdélník → 4 úsečky (explode skicáře); kružnici rozložit nelze", async () => {
    const r = await ok("skica XY: obdélník 40 20\nrozložit e1");
    expect(r.sk.entities.map((e) => e.type)).toEqual(["line", "line", "line", "line"]);
    expect(r.sk.entities.map(geom)).toEqual(explode({ id: "x", type: "rect", cx: 0, cy: 0, w: 40, h: 20, r: 0, angle: 0 }).map(geom));
    expect((await runText("skica XY: kružnice 10\nexplode e1")).errors.join()).toMatch(/rozložit lze/);
  });
});

describe("SK-050 Měřit: měřit skica e1 [e2] · měřit e1.a e2.b – tytéž řádky jako panel Měřit (measurePicks)", () => {
  it("SK-050 délka, vzdálenost bodů, úhel dvou úseček, dvě kružnice; skica se nemění", async () => {
    const t = "skica XY: úsečka 0 0 30 40; úsečka 0 0 50 0; kružnice 10 v 100 0; kružnice 10 v 130 0";
    const r = await ok(`${t}\nměřit skica e1\nměřit e1.b e2.b\nmeasure sketch e1 e2\nmessen skizze e3 e4`);
    expect(r.log.filter((l) => l.startsWith("="))).toHaveLength(4);
    expect(r.log.join("\n")).toMatch(/Úsečka: Délka 50 mm/);
    expect(r.log.join("\n")).toMatch(/Vzdálenost bodů: Vzdálenost 44,721 mm/);
    expect(r.log.join("\n")).toMatch(/Dvě kružnice: Vzdálenost středů 30 mm · Mezera 20 mm/);
    const rows = measurePicks(r.sk.entities, [{ kind: "line", ref: { e: "e1", k: "self" } }, { kind: "line", ref: { e: "e2", k: "self" } }], (n, d = 3) => String(Math.round(n * 10 ** d) / 10 ** d).replace(".", ","));
    expect(r.log.join("\n")).toContain(rows.rows[0][1]);
    expect(parseSketchToolLine("měřit E5")).toBeNull(); // hrana tělesa – 3D měření
  });
});

describe("SK-054 Body ze seznamu, SK-053 Import DXF, SK-055 Podklad", () => {
  it("SK-054 body ze seznamu: lomená čára / spline / úsečky, body ukotvené jako dialog (entitiesFromPoints), volně bez ukotvení", async () => {
    const r = await ok("skica XY\nbody ze seznamu úsečky 0 0 10 5 20;0 30,5 8");
    expect(r.sk.entities.map((e) => e.type)).toEqual(["line", "line", "line"]);
    expect(ent(r.sk, "e3")).toMatchObject({ b: [30.5, 8] });
    expect(r.sk.constraints?.filter((c) => c.type === "fixed").length).toBeGreaterThan(0);
    expect(analyzeSketch(r.sk.entities, r.sk.constraints, r.sk.dims).status).toBe("full");
    const s = await ok("skica XY\npoints from list spline free 0 0 10 5 20 0");
    expect(s.sk.entities[0].type).toBe("spline");
    expect(s.sk.constraints ?? []).toEqual([]);
    expect((await runText("skica XY\nbody ze seznamu 0 0 10")).errors.join()).toMatch(/lichý počet/);
  });
  const dxf = ["0", "SECTION", "2", "ENTITIES", "0", "LINE", "8", "0", "10", "0", "20", "0", "11", "40", "21", "0", "0", "CIRCLE", "8", "B", "10", "20", "20", "10", "40", "5", "0", "ENDSEC", "0", "EOF", ""].join("\n");
  const files: Record<string, Uint8Array> = { "obrys.dxf": new TextEncoder().encode(dxf) };
  const readInput = async (n: string) => {
    if (!files[n]) throw new Error(`soubor ${n} není přiložen`);
    return { name: n, data: files[n] };
  };
  it("SK-053 skica import \"x.dxf\": entity DXF do skici (dxfForSketch dialogu), volby posun / hladiny", async () => {
    const r = await runText('skica XY: kružnice 4 v 100 100\nskica import "obrys.dxf"', undefined, { readInput });
    expect(r.errors).toEqual([]);
    const sk = sketchOf(r.doc);
    expect(sk.entities.map((e) => `${e.id} ${e.type}`)).toEqual(["e1 circle", "e2 line", "e3 circle"]);
    expect(r.log.join()).toMatch(/importováno z „obrys.dxf“: 2 entit/);
    const o = await runText('skica XY\nskica import "obrys.dxf" posun 10 0 hladiny B', undefined, { readInput });
    expect(sketchOf(o.doc).entities).toEqual([expect.objectContaining({ type: "circle", cx: 30, cy: 10, r: 5 })]);
    expect((await runText('skica XY\nskica import "obrys.dxf"')).errors.join()).toMatch(/přiložte/);
  });
  it("SK-055 skica import \"x.png\": obrázek jako podklad skici (doc.underlays, newUnderlay), šířka a střed", async () => {
    const png = new Uint8Array(40);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    new DataView(png.buffer).setUint32(16, 400);
    new DataView(png.buffer).setUint32(20, 200);
    expect(imageSize(png)).toEqual({ type: "image/png", w: 400, h: 200 });
    files["plan.png"] = png;
    const r = await runText('skica XY: kružnice 4\nskica import "plan.png" šířka 100 střed 50 25', undefined, { readInput });
    expect(r.errors).toEqual([]);
    const sk = sketchOf(r.doc);
    const u = r.doc.underlays?.[sk.id];
    expect(u).toMatchObject({ w: 400, h: 200, x: 50, y: 25, mmPerPx: 0.25, name: "plan.png" });
    expect(u?.src.startsWith("data:image/png;base64,")).toBe(true);
    expect(sk.entities.length).toBe(1); // geometrie skici beze změny
    expect(r.log.join()).toMatch(/podklad „plan.png“ 400 × 200 px, šířka 100 mm/);
    files["x.pdf"] = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
    expect((await runText('skica XY\nskica import "x.pdf"', undefined, { readInput })).errors.join()).toMatch(/PDF jako podklad/);
  });
});

describe("uchopení textem (SK-056 až SK-067, SK-051): přepínač `uchopení <druh> zap|vyp` + bod odkazem při kreslení", () => {
  const modes: [string, SnapMode, string][] = [
    ["SK-056", "end", "koncový bod"],
    ["SK-057", "mid", "střed úsečky"],
    ["SK-058", "center", "střed křivky"],
    ["SK-059", "quad", "kvadrant"],
    ["SK-060", "int", "průsečík"],
    ["SK-061", "near", "na křivce"],
    ["SK-062", "perp", "kolmo"],
    ["SK-063", "tan", "tečně"],
    ["SK-064", "origin", "počátek"],
    ["SK-065", "infer", "vodítka"],
    ["SK-066", "auto", "vazby"],
    ["SK-067", "dims", "kóty"],
    ["SK-051", "grid", "mřížka"],
  ];
  it.each(modes)("%s uchopení %s: příkaz `uchopení %s vyp` (API příkaz pro skicář, v CLI ℹ bez okna)", (_id, mode, word) => {
    const op = parseAgentText(`uchopení ${word} vyp`).ops[0];
    expect(op).toMatchObject({ k: "api", cmd: { kind: "snap", modes: [mode], on: false } });
    expect(parseSnapCommand(["snap", ...word.split(" "), "on"])).toMatchObject({ modes: [mode], on: true });
  });
  it("názvy druhů uchopení ve výpisu mají překlad EN / DE", async () => {
    const { SNAP_MODE_LABEL } = await import("../agent-sketch-tools");
    const { setLang, tr } = await import("../i18n");
    for (const lang of ["en", "de"] as const) {
      setLang(lang);
      expect(Object.values(SNAP_MODE_LABEL).filter((l) => tr(l) === l)).toEqual([]);
    }
    setLang("cs");
  });
  it("uchopení vše / výpis / přepnutí / EN a DE / chyba", () => {
    expect(parseSnapCommand(["uchopení", "vše", "zap"])).toEqual({ kind: "snap", modes: SNAP_OSNAP, on: true });
    expect(parseSnapCommand(["uchopení"])).toEqual({ kind: "snap", modes: [], on: null });
    expect(parseSnapCommand(["snap", "intersection", "perpendicular"])).toEqual({ kind: "snap", modes: ["int", "perp"], on: null });
    expect(parseSnapCommand(["fang", "schnittpunkt", "aus"])).toEqual({ kind: "snap", modes: ["int"], on: false });
    expect(() => parseSnapCommand(["uchopení", "vlevo"])).toThrow(/neznámé slovo/);
    expect(() => parseSnapCommand(["uchopení", "zap"])).toThrow();
  });
  // bod odkazem = co uchopení dělá kurzoru; vazby jako skicář se zapnutými AV (lastAuto)
  const base = "skica XY: úsečka 0 0 40 0; kružnice 20 v 60 0; úsečka 20 -10 20 30";
  const draw = async (line: string) => {
    const r = await ok(`${base}\n${line}`);
    const added = r.sk.entities.filter((e) => !["e1", "e2", "e3"].includes(e.id));
    return { ...r, added, cons: (r.sk.constraints ?? []).map((c) => `${c.type} ${c.refs.map((x) => `${x.e}.${x.k}`).join(" ")}`) };
  };
  it("SK-056 koncový bod: úsečka e1.b … → Totožnost", async () => {
    const r = await draw("úsečka e1.b 40 30");
    expect(r.added[0]).toMatchObject({ a: [40, 0], b: [40, 30] });
    expect(r.cons).toEqual(["coincident e1.b e4.a"]);
  });
  it("SK-057 střed úsečky: e1.střed → Ve středu", async () => {
    const r = await draw("úsečka e1.střed 20 -20");
    expect(r.added[0]).toMatchObject({ a: [20, 0] });
    expect(r.cons).toEqual(["midpoint e4.a e1.self"]);
  });
  it("SK-058 střed křivky: e2.střed → Totožnost se středem kružnice", async () => {
    const r = await draw("kružnice 6 v e2.střed");
    expect(r.added[0]).toMatchObject({ cx: 60, cy: 0 });
    expect(r.cons).toEqual(["coincident e2.center e4.center"]);
  });
  it("SK-059 kvadrant: e2.q1 → Totožnost s kvadrantem", async () => {
    const r = await draw("úsečka 60 30 e2.q1");
    expect(r.added[0]).toMatchObject({ b: [60, 10] });
    expect(r.cons).toEqual(["coincident e2.q1 e4.b"]);
  });
  it("SK-060 průsečík: x(e1,e3) → bod průsečíku (bez vazby, jako skicář); více průsečíků = výběr číslem", async () => {
    const r = await draw("úsečka x(e1,e3) 20 -30");
    expect(r.added[0]).toMatchObject({ a: [20, 0] });
    expect(r.cons).toEqual([]);
    const two = "skica XY: úsečka 0 0 100 0; kružnice 20 v 60 0";
    expect((await runText(`${two}\núsečka 0 50 x(e2,e1)`)).errors.join()).toMatch(/průsečíků: 1 \[50; 0\], 2 \[70; 0\]/);
    expect(ent((await ok(`${two}\núsečka 0 50 průsečík(e2,e1,2)`)).sk, "e3")).toMatchObject({ b: [70, 0] });
  });
  it("SK-061 na křivce: na(e2,60,20) → bod na kružnici + Bod na křivce", async () => {
    const r = await draw("úsečka 0 30 na(e2,60,20)");
    expect(r.added[0]).toMatchObject({ b: [60, 10] });
    expect(r.cons).toEqual(["pointOnCurve e4.b e2.self"]);
  });
  it("SK-062 kolmo: kolmo(e1) = pata kolmice z předchozího bodu", async () => {
    const r = await draw("úsečka 10 25 kolmo(e1)");
    expect(r.added[0]).toMatchObject({ a: [10, 25], b: [10, 0] });
    expect((await runText(`${base}\núsečka kolmo(e1) 5 5`)).errors.join()).toMatch(/chybí předchozí bod/);
  });
  it("SK-063 tečně: tečně(e2,1) = bod dotyku tečny z předchozího bodu (resolvePt = tangentPoints skicáře)", async () => {
    const r = await draw("úsečka 60 -40 tečně(e2,1)");
    const b = (r.added[0] as Extract<SketchEntity, { type: "line" }>).b;
    expect(Math.hypot(b[0] - 60, b[1])).toBeCloseTo(10, 3);
    expect((b[0] - 60) * (b[0] - 60) + b[1] * (b[1] + 40)).toBeCloseTo(0, 3); // poloměr ⟂ tečna
    expect((await runText(`${base}\núsečka 60 -40 tečně(e2)`)).errors.join()).toMatch(/2 tečny/);
    expect(resolvePt(sketchOf((await ok(base)).doc), { ref: "tan(e2,2)" }, [60, -40]).kind).toBe("tan");
  });
  it("SK-064 počátek: počátek jako bod (bez vazby; v textu vazby i kóty umí `počátek` dál)", async () => {
    const r = await draw("úsečka počátek 0 30");
    expect(r.added[0]).toMatchObject({ a: [0, 0], b: [0, 30] });
  });
  it("SK-066 bez vazeb: odkazy bez automatických vazeb (vypnuté AV)", async () => {
    const r = await draw("úsečka e1.b 40 30 bez vazeb");
    expect(r.cons).toEqual([]);
  });
});

describe("SK-068 Dokončit skicu, SK-069 Zavřít skicu", () => {
  it("SK-068 skica dokončit: ukončí blok skici, stav určenosti, skica zůstane; aplikace zavře editor", async () => {
    const closed: string[] = [];
    const r = await runText("skica XY: obdélník 40 20\nskica dokončit", undefined, { closeSketch: (id, mode) => closed.push(`${id}:${mode}`) });
    expect(r.errors).toEqual([]);
    expect(r.log.join()).toMatch(/skica „Skica 1“ dokončena: 1 entit/);
    expect(closed).toEqual([`${sketchOf(r.doc).id}:finish`]);
    // řádky za dokončením už nepatří bloku skici (vazba by jinak mířila do skici bloku)
    const p = parseAgentText('skica XY: obdélník 40 20\nskica dokončit\nskica "Jiná"');
    expect(p.ops[2]).toMatchObject({ k: "edit", cmd: { kind: "sketchTool", tool: { kind: "finish", close: false } }, sketch: { line: 1 } });
    expect(p.ops[3]).toMatchObject({ k: "edit", cmd: { kind: "openSketch" }, sketch: { id: "" } });
    expect(parseSketchToolLine("sketch finish")?.block).toBe("close");
  });
  it("SK-069 skica zavřít: prázdnou skicu smaže (jako tlačítko Zavřít), jinou jen zavře", async () => {
    const empty = await runText("skica XY\nskica zavřít");
    expect(empty.errors).toEqual([]);
    expect(empty.doc.features.filter((f) => f.type === "sketch")).toHaveLength(0);
    expect(empty.log.join()).toMatch(/byla prázdná, proto smazána/);
    const full = await runText("skica XY: kružnice 10\nskizze schließen");
    expect(full.doc.features.filter((f) => f.type === "sketch")).toHaveLength(1);
    expect(full.log.join()).toMatch(/zavřena/);
  });
});

describe("jedna rodina příkazů: názvy jako samostatný 2D CAD (cad/draft) a kolize se 3D příkazy", () => {
  const map: [string, keyof typeof TOOL_WORDS][] = [
    ["TRIM", "trim"],
    ["EXTEND", "extend"],
    ["BREAKATPOINT", "split"],
    ["FILLET", "fillet"],
    ["CHAMFER", "chamfer"],
    ["MOVE", "move"],
    ["COPY", "copy"],
    ["ROTATE", "rotate"],
    ["MIRROR", "mirror"],
    ["SCALE", "scale"],
    ["ARRAY", "pattern"],
    ["ARRAYPOLAR", "patternCirc"],
    ["ARRAYRECT", "patternLin"],
    ["EXPLODE", "explode"],
  ];
  it.each(map)("2D CAD %s: všechny názvy (CS/EN/DE) platí i ve skice dílu", (id, kind) => {
    const def = commands().find((c) => c.id === id)!;
    const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
    for (const n of [...def.names.cs, ...def.names.en, ...def.names.de]) expect([kind, TOOL_WORDS[kind].has(fold(n))]).toEqual([kind, true]);
  });
  it("3D příkazy se stejným slovem zůstávají 3D (bez id entity skici)", () => {
    for (const l of ["zrcadlit XY", "pole 4 rozteč 20 směr X", "kopie těleso 2 posun 0 0 10", "rozdělit XY odsazení 5", "měřit F3 F7", "prodloužit E5 10 G1", "srazit 2 hrany horní", "rotovat 360 osa Z", "drehen 360 achse Z", "prodloužit", "rotovat"]) expect([l, parseSketchToolLine(l)]).toEqual([l, null]);
    // samotné slovo nástroje bez 3D významu vypíše zápis (ne „neznámý příkaz“)
    for (const w of ["oříznout", "rozložit", "otočit", "měřítko", "trim", "explode"]) expect(parseAgentText(w).errors[0]?.message ?? "").toMatch(/e1|e3/);
  });
});

describe("návod: ukázka rodiny ručních nástrojů skicáře", () => {
  it("blok kódu z AGENT_GUIDE proběhne bez chyby (sražený roh, pole, zrcadlení, odkazy, tečný oblouk, měření, dokončení)", async () => {
    const { AGENT_GUIDE } = await import("../agent-guide");
    const block = /```\n(# rám skicy nástroji skicáře[\s\S]*?)```/.exec(AGENT_GUIDE)?.[1];
    expect(block).toBeTruthy();
    const r = await runText(block!);
    expect(r.errors).toEqual([]);
    const sk = sketchOf(r.doc);
    expect(sk.entities.length).toBe(9);
    expect(r.log.join("\n")).toMatch(/Úsečka: Délka 55 mm/);
    expect(r.log.join("\n")).toMatch(/dokončena/);
  });
});

describe("R14: rodina v návodu, taháku a nápovědě CLI", () => {
  it("návod má oddíl s tabulkou, tahák odkazuje hledáním (cs / en / de, ≤ 5 kB), AGENT_COMMANDS nese všechny příkazy rodiny", async () => {
    const { AGENT_GUIDE } = await import("../agent-guide");
    const { AGENT_CHEATSHEET } = await import("../agent-cheatsheet");
    const { AGENT_COMMANDS } = await import("../agent");
    const { searchSections } = await import("../help/answer");
    const { setLang } = await import("../i18n");
    expect(AGENT_GUIDE).toMatch(/### Ruční nástroje skicáře textem – oříznout/);
    expect(AGENT_GUIDE).not.toMatch(/nemají vlastní\s+příkaz/);
    for (const [lang, q] of [["cs", "nápověda hledat oříznout"], ["en", "help search trim"], ["de", "hilfe suchen stutzen"]] as const) {
      expect(AGENT_CHEATSHEET[lang]).toContain(q);
      expect(new TextEncoder().encode(AGENT_CHEATSHEET[lang]).length).toBeLessThanOrEqual(5120);
      setLang(lang);
      const hits = searchSections(q.split(" ").slice(2).join(" "), lang);
      // první zásah: oddíl návodu nebo řádek nápovědy CLI s rodinou (oříznout …); oddíl návodu mezi prvními třemi
      const family = (h: (typeof hits)[number]) => /Ruční nástroje skicáře textem/.test(h.chunk.title) || h.chunk.cmds.some((c) => /^oříznout e2/.test(c));
      expect(family(hits[0]), `${lang}: ${hits.slice(0, 4).map((h) => `${h.chunk.src}:${h.chunk.title.slice(0, 40)}|${h.chunk.cmds[0]?.slice(0, 30)}`).join(" ‖ ")}`).toBe(true);
      expect(hits.slice(0, 3).some((h) => /Ruční nástroje skicáře textem/.test(h.chunk.title))).toBe(true);
    }
    setLang("cs");
    const all = AGENT_COMMANDS.map((c) => c.cmd).join("\n");
    for (const w of ["oříznout e2", "prodloužit e1.b", "rozdělit e1 v", "zaoblit roh", "srazit roh", "rozložit e1", "přesunout e1 o", "kopírovat e1", "otočit e1", "měřítko e1", "zrcadlit e1 osa", "pole e1 3 krok", "pole e1 kruhové", "kružnice body", "obdélník body", "oblouk středem", "oblouk tečně", "drážka oblouk", "body ze seznamu", "měřit skica", "skica import", "skica dokončit", "skica zavřít", "uchopení", "kolmo(e1)"])
      expect(all, w).toContain(w);
  });
});
