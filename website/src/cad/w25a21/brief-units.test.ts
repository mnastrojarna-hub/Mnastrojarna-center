/**
 * Vlna 25 kolo 5 (A21): čtení zadání podle role čísel, odvození jen z geometrických vztahů zadání a úhel natočeného pole.
 * Syntetická zadání – žádná data zákazníka.
 */
import { describe, expect, it } from "vitest";
import { briefFacts, briefNumbers, briefTokens } from "./brief-facts";
import { checkDerivation, inSet, roleSet } from "./brief-derive";
import { foldAngle, labelHasAngle, pcdAngled, startAngleDeg } from "./pcd-angle";

const roles = (t: string) => briefTokens(t).toks.map((x) => `${x.role}:${x.v}`);

describe("A21 bod 4: parser zadání", () => {
  it("souřadnice v závorce nejsou desetinné číslo: (120,12) = poloha 120 a 12, ne 120,12", () => {
    const n = briefNumbers("Profil (20,0) (120,0) (120,12) (40,50)");
    expect(n).not.toContain(120.12);
    expect(n).toEqual([20, 0, 120, 0, 120, 12, 40, 50]);
    expect(roles("bod (120,12)")).toEqual(["pos:120", "pos:12"]);
    // se středníkem je čárka desetinná
    expect(briefNumbers("(−4; 44, 0; 44)")).toEqual([4, 44, 0, 44]);
    expect(briefNumbers("bod (1,5; 2,25)")).toEqual([1.5, 2.25]);
  });
  it("desetinná čárka, rozsah, ×, Ø, M, H7, °", () => {
    expect(briefNumbers("tloušťka 2,5 mm")).toEqual([2.5]);
    expect(briefNumbers("Hirth r 25–60")).toEqual([25, 60]);
    expect(roles("Deska 80 × 50 × 10")).toEqual(["len:80", "len:50", "len:10"]);
    expect(roles("Ø120 × 12")).toEqual(["dia:120", "len:12"]);
    expect(roles("4× Ø10 skrz")).toEqual(["count:4", "dia:10"]);
    expect(roles("2 díry Ø6 H7 hloubka 10")).toEqual(["count:2", "dia:6", "len:10"]);
    expect(roles("závit M8")).toEqual(["thread:8"]);
    expect(roles("první pod úhlem 11,25°")).toEqual(["angle:11.25"]);
    expect(roles("zaoblení R5")).toEqual(["rad:5"]);
    // norma, materiál a drsnost nejsou rozměry
    expect(briefNumbers("ISO 2768-mK, ocel 11 523, Ra 3,2, výkres A3")).toEqual([]);
  });
  it("díry zadání: Ø, počet, roztečná kružnice, úhel, hloubka, středová", () => {
    const f = briefFacts(["Talíř Ø120 × 12. Středový otvor Ø40 skrz. 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90. Celková výška 32."]);
    expect(f.holes.map((h) => [h.d, h.n, h.pcr ?? null, !!h.center])).toEqual([
      [40, 1, null, true],
      [10, 4, 45, false],
    ]);
    expect(f.totalHeight).toBe(32);
    const k = briefFacts(["16 otvorů Ø8 skrz na r 108, první pod úhlem 11,25°; 2 díry Ø6 H7 hloubka 10 na r 30"]);
    expect(k.holes.map((h) => [h.d, h.n, h.pcr, h.ang ?? null, h.depth ?? null])).toEqual([
      [8, 16, 108, 11.25, null],
      [6, 2, 30, null, 10],
    ]);
    const d = briefFacts(["Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20"]);
    // stejné zadání zapsané znovu je tentýž požadavek (ne 2 díry, ne 2 obálky)
    const twice = briefFacts(["Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20", "Deska 80 ×  50 × 10, díra Ø8 skrz v 20; 20 "]);
    expect([twice.holes.length, twice.tuples.length]).toEqual([d.holes.length, d.tuples.length]);
    expect(d.holes[0]).toMatchObject({ d: 8, n: 1, pos: [[20, 20]] });
  });
});

describe("A21 bod 2: odvození", () => {
  const toks = briefTokens("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20").toks;
  const set = roleSet(toks);
  it("role: délka ± délka, poloha od protější hrany, Ø/2 – ale ne poloha − průměr", () => {
    for (const v of [80, 50, 10, 60, 30, 40, 4, 70, 90]) expect(inSet(v, set), String(v)).toBe(true);
    for (const v of [12, 13, 28, 7]) expect(inSet(v, set), String(v)).toBe(false);
  });
  it("odvozeno musí být výpočet z čísel zadání, který dá kótu, a geometrický vztah", () => {
    expect(checkDerivation("80 − 20", 60, toks, [], () => undefined)).toMatchObject({ ok: true });
    expect(checkDerivation("20 − 8", 12, toks, [], () => undefined)).toMatchObject({ ok: false, why: expect.stringMatching(/průměr s délkou nebo polohou/) });
    expect(checkDerivation("80 − 50", 12, toks, [], () => undefined)).toMatchObject({ ok: false, why: expect.stringMatching(/výraz dává 30, kóta má 12/) });
    expect(checkDerivation("80 − 67", 13, toks, [], () => undefined)).toMatchObject({ ok: false, why: expect.stringMatching(/nejsou v zadání/) });
    expect(checkDerivation("dle zadání", 13, toks, [], () => undefined)).toMatchObject({ ok: false });
    const k = briefTokens("16 otvorů Ø8 skrz na r 108, první pod úhlem 11,25°; obrys Ø240").toks;
    expect(checkDerivation("120 + 108 · cos 11,25°", 225.926, k, [], () => undefined)).toMatchObject({ ok: true });
    expect(checkDerivation("16 · 8", 128, k, [], () => undefined)).toMatchObject({ ok: false });
  });
});

describe("A15 zbytek: úhel natočeného pole na roztečné kružnici", () => {
  it("úhel v rozteči, popis s úhlem, začátek rovnoměrného pole", () => {
    expect(foldAngle(11.25, 22.5)).toBeCloseTo(11.25);
    expect(foldAngle(33.75, 22.5)).toBeCloseTo(11.25);
    expect(foldAngle(90, 22.5)).toBeCloseTo(0);
    const p = pcdAngled({ center: [0, 0, 0], dir: [0, 0, 1], step: 22.5 }, [105.926, 21.07, 0], 2)!;
    expect(p.d).toBeCloseTo(216, 2);
    expect(p.ang).toBeCloseTo(11.25, 2);
    expect(pcdAngled({ center: [0, 0, 0], dir: [0, 0, 1] }, [105.926, 21.07, 0], 2)).toBeNull();
    expect(labelHasAngle("Ø216,002 / 11,25°", 11.25)).toBe(true);
    expect(labelHasAngle("Ø216,002", 11.25)).toBe(false);
    expect(labelHasAngle("Ø216 / 15°", 11.25)).toBe(false);
    const a = Array.from({ length: 16 }, (_, i) => ((11.25 + 22.5 * i) * Math.PI) / 180);
    expect(startAngleDeg(a, 16)).toBe(11.25);
    // LT28-19: šest děr, první nahoře na svislé ose – úhel není potřeba; pootočené o 20° ho mají dál
    const six = (o: number) => Array.from({ length: 6 }, (_, k) => ((o + k * 60) * Math.PI) / 180);
    expect(startAngleDeg(six(90), 6)).toBeNull();
    expect(startAngleDeg(six(20), 6)).toBe(20);
    // lichý počet: devět děr s první nahoře; na listu (y dolů) je to −90°
    for (const o of [90, -90, 180]) expect(startAngleDeg(Array.from({ length: 9 }, (_, k) => ((o + k * 40) * Math.PI) / 180), 9)).toBeNull();
    expect(startAngleDeg([0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2], 4)).toBeNull();
  });
});

describe("integrace kola 5: souhra A21 × zadání se změnou a počtem", () => {
  it("Ø tělesa před „, N děr“ není průměr díry; „6× díra Ø10“ = 6 kusů", () => {
    const f = briefFacts(["Kolo Ø120 × 20, 6× díra Ø10 skrz na roztečné kružnici Ø90"]);
    expect(f.holes.map((h) => [h.d, h.n, h.pcr ?? null])).toEqual([[10, 6, 45]]);
    // „kolo Ø140, 8 děr“ – Ø140 patří kolu, ne dírám
    expect(briefFacts(["kolo Ø140, 8 děr"]).holes).toEqual([]);
  });
  it("pozdější zadání „…, 8 děr“ bez průměru mění počet jediné skupiny děr; víc skupin = beze změny", () => {
    const f = briefFacts(["Kolo Ø120 × 20, 6× díra Ø10 skrz na roztečné kružnici Ø90", "Změna zákazníka: kolo Ø140, 8 děr"]);
    expect(f.holes.map((h) => [h.d, h.n])).toEqual([[10, 8]]);
    const g = briefFacts(["4× Ø10 skrz na roztečné kružnici Ø90. 6× Ø6 skrz na roztečné kružnici Ø60", "Změna: 8 děr"]);
    expect(g.holes.map((h) => [h.d, h.n])).toEqual([[10, 4], [6, 6]]);
  });
  // kolo 6 (a21c, záměrná změna): „(změna na Ø22)“ je změna zadání – starý Ø20 už není požadavek (dřív připouštělo obojí)
  it("dvě skupiny děr za čárkou se nesloučí; „(změna na Ø22)“ platí jen Ø22", () => {
    const f = briefFacts(["Příruba Ø60 × 12, otvor Ø20 skrz (změna na Ø22), 6 děr Ø6 skrz rovnoměrně na roztečné kružnici Ø44"]);
    expect(f.holes.map((h) => [h.d, h.alt ?? null, h.n, h.pcr ?? null])).toEqual([
      [22, null, 1, null],
      [6, null, 6, 22],
    ]);
  });
});

describe("integrace kola 5: lineární řada děr v zadání", () => {
  it("„díra Ø6 skrz v 10; 15, 3× po 10 ve směru X“ = 3 díry v 10;15, 20;15, 30;15", () => {
    const f = briefFacts(["Deska 40 × 30 × 10, díra Ø6 skrz v 10; 15, 3× po 10 ve směru X"]);
    expect(f.holes.map((h) => [h.d, h.n, h.pos])).toEqual([[6, 3, [[10, 15], [20, 15], [30, 15]]]]);
    // bez směru: jen počet, polohy nekontrolované (nic se nedomýšlí)
    expect(briefFacts(["díra Ø6 skrz v 10; 15, 3× po 10"]).holes.map((h) => [h.n, h.pos])).toEqual([[3, []]]);
  });
});
