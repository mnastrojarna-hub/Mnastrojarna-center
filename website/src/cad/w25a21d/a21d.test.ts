/**
 * Vlna 25 kolo 7 (A21, stopa a21d): čtení zadání – změna ve STEJNÉM zadání (N3), jednotky (N2), závity a polohy ve výčtu
 * (P2), změna bez Ø jen pro odpovídající rozměr (bod 4). Čisté funkce, syntetická zadání – žádná data zákazníka.
 */
import { describe, expect, it } from "vitest";
import { briefFacts, briefNumbers } from "../w25a21/brief-facts";
import { briefChanges } from "../w25a21/brief-change";
import { geomFindings } from "../w25a21/brief-geom";
import { briefToMm } from "./brief-units";
import { threadFindings, threadKey } from "./brief-thread";
import { bestVariant } from "./change-variants";
import type { MeasureCyl } from "../measure";
import type { Feature, Vec3 } from "../types";

const hole = (d: number, u: number, v: number, through = true, depth = 10): MeasureCyl => ({ diameter: d, radius: d / 2, axis: [0, 0, 1], from: [u, v, 0], to: [u, v, 10], length: 10, span: 360, faces: [1], entry: [u, v, 10], through, depth } as MeasureCyl);
const box = (x: number, y: number, z: number): [Vec3, Vec3] => [[0, 0, 0], [x, y, z]];
const ctx = { derived: () => true, changes: [] as { from: number; to: number }[], sourceNums: [] as number[] };
const mis = (f: ReturnType<typeof geomFindings>) => f.filter((x) => x.kind === "mismatch").map((x) => x.text);
const holesOf = (t: string | string[]) => briefFacts(Array.isArray(t) ? t : [t]).holes.map((h) => [h.d, h.n]);
const tapped = (thread: string, depth: number, threadDepth?: number): Feature => ({ id: "h1", name: "Díra 1", type: "hole", position: [40, 25, 0], axis: "Z", flip: false, diameter: 6.8, depth, cbDiameter: 0, cbDepth: 0, kind: "tapped", thread, ...(threadDepth !== undefined ? { threadDepth } : {}) } as Feature);

describe("N3: změna „z ØA na ØB“ ve STEJNÉM zadání jako původní rozměr = jedna díra", () => {
  it("jedno zadání: Ø20 → Ø22 jedna díra (dřív 2×); dvě zadání beze změny chování", () => {
    const one = "Příruba Ø60 × 12, otvor Ø20 skrz, 6 děr Ø6 skrz rovnoměrně na roztečné kružnici Ø44. Změna: otvor zvětšit z Ø20 na Ø22.";
    expect(holesOf(one)).toEqual([[22, 1], [6, 6]]);
    expect(holesOf(["Příruba Ø60 × 12, otvor Ø20 skrz, 6 děr Ø6 skrz rovnoměrně na roztečné kružnici Ø44", "Změna: otvor zvětšit z Ø20 na Ø22."])).toEqual([[22, 1], [6, 6]]);
    // T05 jako jedno zadání (výchozí stav + pokyn) – Ø42 jednou, Ø10 4×
    const T05 = "Výchozí stav: příruba – talíř Ø120 × 12, náboj Ø60, celková výška 32, středový otvor Ø40 skrz, 4× Ø10 skrz na roztečné kružnici Ø90. Pokyn zákazníka: Středový otvor zvětšit z Ø40 na Ø42 H7, ostatní beze změny.";
    expect(holesOf(T05)).toEqual([[42, 1], [10, 4]]);
    // pokyn před původním stavem, šipka, EN, DE ve stejném zadání
    expect(holesOf("Změna: otvor zvětšit z Ø20 na Ø22. Příruba Ø60 × 12, otvor Ø20 skrz.")).toEqual([[22, 1]]);
    expect(holesOf("Příruba Ø60 × 12, otvor Ø20 skrz, otvor Ø20 → Ø22.")).toEqual([[22, 1]]);
    expect(holesOf("Flange Ø60 × 12, bore Ø20 through. Change: enlarge the bore from Ø20 to Ø22.")).toEqual([[22, 1]]);
    expect(holesOf("Flansch Ø60 × 12, Bohrung Ø20 durchgehend. Änderung: Bohrung von Ø20 auf Ø22 vergrößern.")).toEqual([[22, 1]]);
    // dvě různé díry stejného Ø v jednom zadání se dál sčítají
    expect(holesOf("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Díra Ø8 skrz v 60; 30.")).toEqual([[8, 2]]);
  });
  it("geometrie: jedno zadání se změnou – model Ø22 SHODA, model Ø20 NESHODA", () => {
    const f = briefFacts(["Příruba Ø60 × 12, otvor Ø20 skrz. Změna: otvor zvětšit z Ø20 na Ø22."]);
    const g = (d: number) => geomFindings(f, { holes: [hole(d, 0, 0)], bbox: [[-30, -30, 0], [30, 30, 12]], features: [] }, ctx);
    expect(mis(g(22))).toEqual([]);
    expect(mis(g(20))).toEqual([expect.stringMatching(/díra Ø22 ze zadání/)]);
  });
});

describe("N2: jednotky zadání → mm", () => {
  it("cm / in / palce / ″ / Zoll, řetěz čísel před jednotkou, počty a úhly beze změny", () => {
    expect(briefToMm("Deska 8 × 5 × 1 cm, díra Ø0,8 cm skrz v 2; 2 cm").text).toBe("Deska 80 × 50 × 10 mm, díra Ø8 mm skrz v 20; 20 mm");
    expect(briefNumbers("Deska 4 × 2 × 0,5 in")).toEqual([101.6, 50.8, 12.7]);
    expect(briefNumbers("Deska 4 × 2 palce")).toEqual([101.6, 50.8]);
    expect(briefNumbers("Deska 4″ × 2″")).toEqual([101.6, 50.8]);
    expect(briefNumbers("Platte 4 × 2 Zoll")).toEqual([101.6, 50.8]);
    expect(briefFacts(["Deska 10 × 6 × 1 cm, 4× Ø1 cm skrz, sražení 1 cm × 45°"]).toks.filter((t) => t.role !== "len" || t.v !== 10).map((t) => `${t.role}:${t.v}`)).toEqual(expect.arrayContaining(["count:4", "dia:10", "angle:45"]));
    // „rozměry v cm“ – všechna čísla; závit, norma a formát listu ne
    expect(briefNumbers("Rozměry v cm: deska 8 × 5 × 1, díra Ø0,8 v 2; 2, závit M6, ISO 2768-mK, výkres A3")).toEqual([80, 50, 10, 8, 20, 20, 6]);
    // „in the middle“ není palec; mm zůstává
    expect(briefNumbers("Plate 80 x 50 x 12 mm, hole dia 8 in the middle")).toEqual([80, 50, 12, 8]);
    expect(briefToMm("Deska 80 × 50 × 10 mm").text).toBe("Deska 80 × 50 × 10 mm");
    // idempotentní
    const once = briefToMm("Rozměry v cm: deska 8 × 5 × 1").text;
    expect(briefToMm(once).text).toBe(once);
    expect(briefFacts(["Deska 8 × 5 × 1 cm"]).units).toMatch(/cm → mm \(× 10\): 8 → 80/);
  });
  it("geometrie: zadání v cm s modelem v mm stejných čísel = NESHODA, správný model SHODA", () => {
    const f = briefFacts(["Deska 8 × 5 × 1 cm, díra Ø0,8 cm skrz v 2; 2 cm"]);
    expect(mis(geomFindings(f, { holes: [hole(8, 20, 20)], bbox: box(80, 50, 10), features: [] }, ctx))).toEqual([]);
    const bad = mis(geomFindings(f, { holes: [hole(0.8, 2, 2)], bbox: box(8, 5, 1), features: [] }, ctx));
    expect(bad.join("\n")).toMatch(/rozměry tělesa: zadání 80 × 50 × 10/);
    expect(bad.join("\n")).toMatch(/díra Ø8 ze zadání/);
    const inch = briefFacts(["Deska 4 × 2 × 0,5 in"]);
    expect(mis(geomFindings(inch, { holes: [], bbox: box(4, 2, 0.5), features: [] }, ctx))).toHaveLength(1);
    expect(mis(geomFindings(inch, { holes: [], bbox: box(101.6, 50.8, 12.7), features: [] }, ctx))).toEqual([]);
  });
});

describe("P2: závit a polohy ve výčtu ze zadání", () => {
  it("závit M8 / M10×1,25, hloubka závitu / díry", () => {
    expect(briefFacts(["Deska 80 × 50 × 10, závit M8 hloubka 10 v 40; 25"]).holes.map((h) => [h.thread, h.n, h.pos, h.depth])).toEqual([["M8", 1, [[40, 25]], 10]]);
    const f = briefFacts(["Deska 80 × 50 × 20, závit M10×1,25 hloubka závitu 12, hloubka díry 16 v 40; 25"]).holes[0];
    expect([f.thread, f.tdepth, f.ddepth, f.pos]).toEqual(["M10x1,25", 12, 16, [[40, 25]]]);
    expect(threadKey("M8")).toBe(threadKey("M8×1,25"));
    expect(threadKey("M10×1,25")).not.toBe(threadKey("M10"));
  });
  it("závit proti prvkům stromu: správný model bez nálezu, M10 / hloubka 6 / hladká díra = NESHODA", () => {
    const bh = briefFacts(["Deska 80 × 50 × 10, závit M8 hloubka 10 v 40; 25"]).holes[0];
    expect(threadFindings(bh, [tapped("M8", 10)])).toEqual([]);
    expect(threadFindings(bh, [tapped("M10", 10)]).map((x) => x.text)).toEqual([expect.stringMatching(/závit M8 ze zadání: model má M10/)]);
    expect(threadFindings(bh, [tapped("M8", 6)]).map((x) => x.text)).toEqual([expect.stringMatching(/hloubka závitu M8: model 6, zadání 10/)]);
    expect(threadFindings(bh, [{ ...(tapped("M8", 10) as object), thread: undefined, kind: "simple", diameter: 8 } as Feature]).map((x) => x.text)).toEqual([expect.stringMatching(/díra bez závitu/)]);
    const b2 = briefFacts(["Deska 80 × 50 × 20, závit M10×1,25 hloubka závitu 12, hloubka díry 16 v 40; 25"]).holes[0];
    expect(threadFindings(b2, [tapped("M10×1,25", 16, 12)])).toEqual([]);
    expect(threadFindings(b2, [tapped("M10×1,25", 14, 12)]).map((x) => x.text)).toEqual([expect.stringMatching(/hloubka díry závitu M10×1,25: model 14, zadání 16/)]);
    expect(threadFindings(b2, [tapped("M10", 16, 12)]).map((x) => x.text)).toEqual([expect.stringMatching(/model má M10/)]);
  });
  it("polohy ve výčtu v závorkách a ve vlastní větě („osy děr … (10; 10, 110; 10, …)“)", () => {
    expect(briefFacts(["Deska 100 × 60 × 10, 2 díry Ø8 skrz v (20; 30), (60; 30)"]).holes.map((h) => [h.n, h.pos])).toEqual([[2, [[20, 30], [60, 30]]]]);
    const f = briefFacts(["Deska 120 × 80 × 15, 4 díry Ø9 skrz v rozích, osy děr 10 mm od hran (10; 10, 110; 10, 10; 70, 110; 70)"]);
    expect(f.holes.map((h) => [h.d, h.n, h.pos])).toEqual([[9, 4, [[10, 10], [110, 10], [10, 70], [110, 70]]]]);
    const ok = [hole(9, 10, 10), hole(9, 110, 10), hole(9, 10, 70), hole(9, 110, 70)];
    expect(geomFindings(f, { holes: ok, bbox: box(120, 80, 15), features: [] }, ctx)).toEqual([]);
    const moved = [hole(9, 10, 10), hole(9, 110, 10), hole(9, 10, 70), hole(9, 108, 68)];
    expect(mis(geomFindings(f, { holes: moved, bbox: box(120, 80, 15), features: [] }, ctx))).toEqual([expect.stringMatching(/poloha díry Ø9: model 108; 68, zadání 110; 70/)]);
  });
  it("kotouč Ø80 × 20 s modelem Ø84 = NESHODA (dřív jen doplněno)", () => {
    const f = briefFacts(["Kotouč Ø80 × 20, středová díra Ø16 skrz"]);
    const cyl = (d: number): Feature => ({ id: "c", name: "Válec 1", type: "cylinder", radius: d / 2, height: 20 } as unknown as Feature);
    expect(mis(geomFindings(f, { holes: [hole(16, 0, 0)], bbox: [[-42, -42, 0], [42, 42, 20]], features: [cyl(84)] }, ctx))).toEqual([expect.stringMatching(/Ø80 × 20: zadání Ø80, model Ø84 × 20/)]);
    expect(mis(geomFindings(f, { holes: [hole(16, 0, 0)], bbox: [[-40, -40, 0], [40, 40, 20]], features: [cyl(80)] }, ctx))).toEqual([]);
  });
});

describe("bod 4: změna bez Ø jen pro odpovídající rozměr", () => {
  it("slovo věty určí druh: šířka / poloha / hloubka / otvor", () => {
    expect(briefChanges("Šířka: místo 40 bude 42.").map((c) => c.target)).toEqual(["len"]);
    expect(briefChanges("Poloha díry: místo 40 bude 42.").map((c) => c.target)).toEqual(["pos"]);
    expect(briefChanges("Hloubka: místo 10 bude 12.").map((c) => c.target)).toEqual(["depth"]);
    expect(briefChanges("Otvor: místo 40 bude 42.").map((c) => c.dia)).toEqual([true]);
    const f = briefFacts(["Deska 100 × 40 × 10, díra Ø8 skrz v 40; 20. Šířka: místo 40 bude 42."]);
    expect(f.tuples[0].vals.map((v) => v.v)).toEqual([100, 42, 10]);
    expect(f.holes[0].pos).toEqual([[40, 20]]);
    expect(f.variants).toBeUndefined();
  });
  it("číslo jen v jednom druhu: změní se jen ten (40 je jen poloha, tloušťka 10 zůstane)", () => {
    const f = briefFacts(["Deska 80 × 50 × 10, díra Ø8 skrz v 40; 20. Místo 40 bude 42."]);
    expect(f.holes[0].pos).toEqual([[42, 20]]);
    expect(f.tuples[0].vals.map((v) => v.v)).toEqual([80, 50, 10]);
    expect(f.variants).toBeUndefined();
  });
  it("nejednoznačná (40 = šířka i poloha): model podle kteréhokoli výkladu K POTVRZENÍ, ne BLOKOVÁNO; jiný model NESHODA", () => {
    const f = briefFacts(["Deska 100 × 40 × 10, díra Ø8 skrz v 40; 20. Změna: místo 40 bude 42."]);
    expect(f.variants?.length).toBe(2);
    expect(f.ambiguous?.[0].options.length).toBe(2);
    const run = (holes: MeasureCyl[], bb: [Vec3, Vec3]) => bestVariant(f, (v) => geomFindings(v, { holes, bbox: bb, features: [] }, ctx));
    for (const g of [run([hole(8, 40, 20)], box(100, 42, 10)), run([hole(8, 42, 20)], box(100, 40, 10))]) {
      expect(mis(g)).toEqual([]);
      expect(g.some((x) => x.kind === "added" && /změna 40 → 42 neuvádí, kterého rozměru se týká/.test(x.text))).toBe(true);
    }
    expect(mis(run([hole(8, 40, 20)], box(100, 40, 10))).length).toBeGreaterThan(0);
    // „40 × 40 × 10“: který ze dvou rozměrů
    const t = briefFacts(["Deska 40 × 40 × 10. Místo 40 bude 42."]);
    expect(t.variants?.map((v) => v.tuples[0].vals.map((x) => x.v))).toEqual([[42, 40, 10], [40, 42, 10]]);
  });
});
