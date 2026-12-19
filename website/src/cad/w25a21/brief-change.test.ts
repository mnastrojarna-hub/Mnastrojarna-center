/**
 * Vlna 25 kolo 6 (A21, stopa a21c): změna zadání slovy, více zadání téže skupiny děr, polohy ze „souměrně ke středu“ a
 * pomocné souřadnice skici. Syntetická zadání – žádná data zákazníka.
 */
import { describe, expect, it } from "vitest";
import { briefChanges } from "./brief-change";
import { briefFacts } from "./brief-facts";
import { geomFindings } from "./brief-geom";
import { symOf } from "./brief-layout";
import { sketchAux } from "./sketch-aux";
import { withSketchAux } from "./sketch-aux-dims";
import type { MeasureCyl } from "../measure";
import type { Feature, Vec3 } from "../types";

const ch = (t: string) => briefChanges(t).map((c) => `${c.dia ? "Ø" : ""}${c.from}>${c.to}`);
const hole = (d: number, u: number, v: number, through = true): MeasureCyl => ({ diameter: d, radius: d / 2, axis: [0, 0, 1], from: [u, v, 0], to: [u, v, 10], length: 10, span: 360, faces: [1], entry: [u, v, 10], through, depth: 10 } as MeasureCyl);
const box = (x: number, y: number, z: number): [Vec3, Vec3] => [[0, 0, 0], [x, y, z]];
const ctx = { derived: () => true, changes: [] as { from: number; to: number }[], sourceNums: [] as number[] };

describe("A21 kolo 6 (1): změna zapsaná slovy", () => {
  it("cs / en / de zápisy změny", () => {
    expect(ch("Změna: středový otvor zvětšit z Ø40 na Ø42.")).toEqual(["Ø40>42"]);
    expect(ch("Středový otvor Ø40 → Ø42 H7")).toEqual(["Ø40>42"]);
    // kolo 7 (a21d, bod 4): slovo „otvor“ určí druh rozměru – změna bez Ø se týká jen průměru díry
    expect(ch("Středový otvor: místo 40 bude 42.")).toEqual(["Ø40>42"]);
    expect(ch("Otvor Ø42 místo Ø40.")).toEqual(["Ø40>42"]);
    expect(ch("Change: enlarge the centre bore from Ø40 to Ø42.")).toEqual(["Ø40>42"]);
    expect(ch("Centre bore Ø42 instead of Ø40.")).toEqual(["Ø40>42"]);
    expect(ch("Änderung: Mittelbohrung von Ø40 auf Ø42 vergrößern.")).toEqual(["Ø40>42"]);
    expect(ch("Mittelbohrung Ø42 statt Ø40.")).toEqual(["Ø40>42"]);
    expect(ch("Deska: tloušťku změnit z 10 na 12.")).toEqual(["10>12"]);
  });
  it("„z ØA na ØB“ bez slovesa změny (přechod kužele) změna není", () => {
    expect(ch("Kužel z Ø40 na Ø20, délka 30.")).toEqual([]);
    expect(ch("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20")).toEqual([]);
  });
  it("starý rozměr už není požadavek: díra Ø40 → Ø42 (jedna díra, ne dvě), počet Ø10 se přes zadání nesčítá", () => {
    const T01 = "Talíř Ø120 × 12. Náboj Ø60 nad talířem, celková výška dílu 32. Středový otvor Ø40 skrz. 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90.";
    const T05 = "Pokyn zákazníka: Středový otvor zvětšit z Ø40 na Ø42 H7, ostatní beze změny. Výchozí stav: příruba T01 (talíř Ø120 × 12, náboj Ø60, výška 32, 4× Ø10 skrz na Ø90).";
    const f = briefFacts([T01, T05]);
    expect(f.holes.map((h) => [h.d, h.n, h.pcr ?? null, h.center])).toEqual([[42, 1, null, true], [10, 4, 45, false]]);
    expect(f.toks.some((t) => t.role === "dia" && t.v === 40)).toBe(false);
    // EN / DE / šipka / „místo“
    for (const c of ["Change: centre bore from Ø40 to Ø42.", "Änderung: Mittelbohrung von Ø40 auf Ø42.", "Středový otvor Ø40 → Ø42.", "Středový otvor: místo Ø40 bude Ø42."]) expect(briefFacts([T01, c]).holes.map((h) => [h.d, h.n]), c).toEqual([[42, 1], [10, 4]]);
    // obálka a celková výška se změnou
    const d = briefFacts(["Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20", "Změna: tloušťku zvětšit z 10 na 12."]);
    expect(d.tuples.map((t) => t.vals.map((v) => v.v))).toEqual([[80, 50, 12]]);
  });
  it("geometrie: změna z Ø40 na Ø42 – model Ø42 SHODA, model Ø40 NESHODA; kóta změna 40→42 bez textu změny", () => {
    const f = briefFacts(["Příruba Ø120 × 12, středový otvor Ø40 skrz.", "Změna: středový otvor zvětšit z Ø40 na Ø42."]);
    const g = (d: number) => geomFindings(f, { holes: [hole(d, 0, 0)], bbox: [[-60, -60, 0], [60, 60, 12]], features: [] }, ctx);
    expect(g(42)).toEqual([]);
    expect(g(40).filter((x) => x.kind === "mismatch").map((x) => x.text)).toEqual([expect.stringMatching(/díra Ø42 ze zadání/)]);
    const only = briefFacts(["Příruba Ø120 × 12, středový otvor Ø40 skrz."]);
    expect(geomFindings(only, { holes: [hole(42, 0, 0)], bbox: [[-60, -60, 0], [60, 60, 12]], features: [] }, { ...ctx, changes: [{ from: 40, to: 42 }] })).toEqual([]);
    // změna tloušťky 10 → 12 díru Ø10 nemění
    const p = briefFacts(["Deska 80 × 50 × 10, díra Ø10 skrz v 20; 20"]);
    expect(geomFindings(p, { holes: [hole(10, 20, 20)], bbox: box(80, 50, 12), features: [] }, { ...ctx, changes: [{ from: 10, to: 12 }] })).toEqual([]);
    // „(změna na Ø22)“: model se starým Ø20 = NESHODA (dřív prošel)
    const z = briefFacts(["Příruba Ø60 × 12, otvor Ø20 skrz (změna na Ø22)"]);
    expect(geomFindings(z, { holes: [hole(20, 0, 0)], bbox: [[-30, -30, 0], [30, 30, 12]], features: [] }, ctx).some((x) => x.kind === "mismatch")).toBe(true);
  });
});

describe("A21 kolo 6 (2): více zadání téže skupiny = jeden požadavek", () => {
  it("opakované / doplňující zadání téže skupiny přepisuje, nesčítá; výslovné „další“ sčítá; v jednom zadání se sčítá", () => {
    expect(briefFacts(["4× Ø10 skrz na roztečné kružnici Ø90", "Doplnění: 4× Ø10 skrz"]).holes.map((h) => [h.d, h.n, h.pcr])).toEqual([[10, 4, 45]]);
    expect(briefFacts(["4× Ø10 skrz na roztečné kružnici Ø90", "Změna: 6× Ø10 skrz"]).holes.map((h) => [h.d, h.n])).toEqual([[10, 6]]);
    expect(briefFacts(["Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20", "Další díra Ø8 skrz v 60; 30"]).holes.map((h) => [h.n, h.pos])).toEqual([[2, [[20, 20], [60, 30]]]]);
    expect(briefFacts(["Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Díra Ø8 skrz v 60; 30"]).holes.map((h) => h.n)).toEqual([2]);
    // otvor téhož Ø bez počtu (jednotné číslo) počet skupiny nemění
    expect(briefFacts(["4× Ø10 skrz na roztečné kružnici Ø90", "Otvor Ø10 odjehlit."]).holes.map((h) => h.n)).toEqual([4]);
  });
  it("geometrie T05: model 4× Ø10 při zadání 4× ve dvou zadáních = bez nálezu počtu", () => {
    const f = briefFacts(["4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90", "Výchozí stav: 4× Ø10 skrz na Ø90."]);
    const holes = [0, 90, 180, 270].map((a) => hole(10, 45 * Math.cos((a * Math.PI) / 180), 45 * Math.sin((a * Math.PI) / 180)));
    expect(geomFindings(f, { holes, bbox: [[-60, -60, 0], [60, 60, 12]], features: [] }, ctx)).toEqual([]);
    // 8 děr dál = navíc (K POTVRZENÍ), 2 díry = NESHODA
    const eight = [0, 45, 90, 135, 180, 225, 270, 315].map((a) => hole(10, 45 * Math.cos((a * Math.PI) / 180), 45 * Math.sin((a * Math.PI) / 180)));
    expect(geomFindings(f, { holes: eight, bbox: [[-60, -60, 0], [60, 60, 12]], features: [] }, ctx).map((x) => x.kind)).toEqual(["added"]);
    expect(geomFindings(f, { holes: holes.slice(0, 2), bbox: [[-60, -60, 0], [60, 60, 12]], features: [] }, ctx).map((x) => x.kind)).toContain("mismatch");
  });
});

describe("A21 kolo 6 (3): polohy ze „souměrně ke středu“, „na středu“, „rovnoměrně“", () => {
  it("rozteč A × B souměrně / rozteč A ve směru X souměrně – lineární, ne roztečná kružnice", () => {
    expect(symOf("4× Ø8 skrz, rozteč 80 × 40 souměrně ke středu desky")).toEqual({ pitch: [80, 40] });
    expect(symOf("dvě díry Ø8 skrz souměrně ke středu desky s roztečí 60 ve směru x.")).toEqual({ pitch: [60], dir: "x" });
    expect(symOf("6 děr Ø10 na roztečné kružnici Ø100")).toBeNull();
    const f = briefFacts(["Deska 100 × 60 × 10, 4× Ø8 skrz, rozteč 80 × 40 souměrně ke středu desky"]);
    expect(f.holes.map((h) => [h.d, h.n, h.pcr ?? null, h.sym])).toEqual([[8, 4, null, { pitch: [80, 40] }]]);
  });
  it("geometrie: souměrné díry = bez nálezu; jiná rozteč / posunuté = NESHODA (ne HOTOVO)", () => {
    const f = briefFacts(["Deska 100 × 60 × 10, 4× Ø8 skrz, rozteč 80 × 40 souměrně ke středu desky"]);
    const at = (pts: [number, number][]) => geomFindings(f, { holes: pts.map(([u, v]) => hole(8, u, v)), bbox: box(100, 60, 10), features: [] }, ctx);
    expect(at([[10, 10], [90, 10], [10, 50], [90, 50]])).toEqual([]);
    expect(at([[15, 10], [85, 10], [15, 50], [85, 50]]).map((x) => x.kind)).toContain("mismatch");
    expect(at([[10, 12], [90, 12], [10, 52], [90, 52]]).map((x) => x.kind)).toContain("mismatch");
    const two = briefFacts(["Deska 100 × 60 × 10, dvě díry Ø8 skrz souměrně ke středu desky s roztečí 60."]);
    const g2 = (pts: [number, number][]) => geomFindings(two, { holes: pts.map(([u, v]) => hole(8, u, v)), bbox: box(100, 60, 10), features: [] }, ctx);
    expect(g2([[20, 30], [80, 30]])).toEqual([]);
    expect(g2([[50, 0], [50, 60]])).toEqual([]); // bez směru: X i Y
    expect(g2([[20, 30], [70, 30]]).map((x) => x.kind)).toContain("mismatch");
    expect(g2([[25, 30], [85, 30]]).map((x) => x.kind)).toContain("mismatch");
  });
  it("„na středu“ / „uprostřed“ = středová díra; mimo střed NESHODA", () => {
    const f = briefFacts(["Deska 100 × 60 × 10, díra Ø12 skrz uprostřed desky"]);
    expect(f.holes[0]).toMatchObject({ d: 12, center: true });
    expect(geomFindings(f, { holes: [hole(12, 50, 30)], bbox: box(100, 60, 10), features: [] }, ctx)).toEqual([]);
    expect(geomFindings(f, { holes: [hole(12, 40, 30)], bbox: box(100, 60, 10), features: [] }, ctx).map((x) => x.kind)).toEqual(["mismatch"]);
  });
  it("rovnoměrně na roztečné kružnici: souměrně k ose (6 děr od 30°) dané zadáním; natočené pole (15°) dál doplněno", () => {
    const f = briefFacts(["Kotouč Ø140 × 20, 6 děr Ø10 skrz rovnoměrně na roztečné kružnici Ø100"]);
    const ring = (a0: number) => [0, 1, 2, 3, 4, 5].map((i) => hole(10, 50 * Math.cos(((a0 + 60 * i) * Math.PI) / 180), 50 * Math.sin(((a0 + 60 * i) * Math.PI) / 180)));
    const bb: [Vec3, Vec3] = [[-70, -70, 0], [70, 70, 20]];
    expect(geomFindings(f, { holes: ring(0), bbox: bb, features: [] }, ctx)).toEqual([]);
    expect(geomFindings(f, { holes: ring(30), bbox: bb, features: [] }, ctx)).toEqual([]);
    expect(geomFindings(f, { holes: ring(15), bbox: bb, features: [] }, ctx).map((x) => x.text)).toEqual([expect.stringMatching(/úhlová poloha děr Ø10 \(15°\)/)]);
  });
  it("pomocné souřadnice skici: přesah trojúhelníku drážky nad čelo není rozměr, průsečík s tělesem ano", () => {
    const sk = (pts: [number, number][]): Feature => ({ id: "s1", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "YZ", offset: 15 }, entities: [{ id: "e1", type: "polyline", points: pts, closed: true }] } as unknown as Feature);
    const bb: [Vec3, Vec3] = [[-120, -120, 0], [120, 120, 70]];
    const a = sketchAux([sk([[-3.5, 70.5], [3.5, 70.5], [0, 67]])], bb);
    expect(a.aux.sort()).toEqual([3.5, 70.5]);
    expect(a.clipped.sort((x, y) => x - y)).toEqual([3, 70]);
    const m = withSketchAux([{ line: "skica YZ odsazení 15: čára -3,5 70,5 3,5 70,5 0 67 uzavřít", values: [15, 3.5, 70.5, 3.5, 70.5, 67] }], a);
    expect(m.flatMap((x) => x.values).sort((x, y) => x - y)).toEqual([3, 15, 67, 70]);
    // jiná šířka drážky s přesahem: průsečík 3,429 se kontroluje (není ze zadání → doplněno)
    const b = sketchAux([sk([[-4, 70.5], [4, 70.5], [0, 67]])], bb);
    expect(b.clipped.some((v) => Math.abs(v - 3.4286) < 0.001)).toBe(true);
    // profil celý v tělese: nic pomocného
    expect(sketchAux([sk([[-3, 70], [3, 70], [0, 67]])], bb)).toEqual({ aux: [], clipped: [] });
  });
});
