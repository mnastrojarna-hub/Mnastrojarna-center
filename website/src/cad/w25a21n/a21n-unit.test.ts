/**
 * Vlna 25 kolo 16b (A21, stopa a21n): obecný parser změn (change-grammar.ts) a kanonický přepis (brief-n.ts) – čisté funkce.
 * Věty z trénovacích sad (ověření kola 15 a sada Y kola 15); odložená sada W se tu nepoužívá.
 */
import { describe, expect, it } from "vitest";
import { parseSentence } from "./change-grammar";
import { briefN } from "./brief-n";
import { briefFacts } from "../w25a21/brief-facts";

const ch = (s: string) => parseSentence(s)?.changes.map((c) => ({ ...c })) ?? null;

describe("a21n: obecný parser změn", () => {
  it("poměr jako cíl a jako změna o (zlomky, procenta, násobky)", () => {
    expect(ch("Make the plate three quarters as wide.")).toEqual([{ feat: "body", prop: "width", val: { k: "mul", m: 0.75 } }]);
    expect(ch("Bohrung 20 % kleiner.")).toEqual([{ feat: "hole", prop: "dia", val: { k: "mul", m: 0.8 } }]);
    expect(ch("Tloušťku na 3/4.")).toEqual([{ feat: "body", prop: "thick", val: { k: "mul", m: 0.75 } }]);
    expect(ch("Desku prodloužit o třetinu.")?.[0].val).toEqual({ k: "mul", m: 4 / 3 });
    expect(ch("Die Platte um ein Viertel kürzen.")).toEqual([{ feat: "body", prop: "len", val: { k: "mul", m: 0.75 } }]);
    expect(ch("Šířku o 10 % menší.")).toEqual([{ feat: "body", prop: "width", val: { k: "mul", m: 0.9 } }]);
    expect(ch("Breite verdreifachen.")).toEqual([{ feat: "body", prop: "width", val: { k: "mul", m: 3 } }]);
  });
  it("výčet více změn se sdíleným slovesem / bez slovesa", () => {
    expect(ch("Délku na 120, šířku na 70 a díru na Ø14.")?.map((c) => [c.prop, c.val])).toEqual([["len", { k: "abs", v: 120 }], ["width", { k: "abs", v: 70 }], ["dia", { k: "abs", v: 14 }]]);
    expect(ch("Length 120, width 70, hole Ø14.")?.length).toBe(3);
    expect(ch("Länge auf 120 und Dicke auf 15, Bohrung bleibt.")?.map((c) => c.prop)).toEqual(["len", "thick"]);
    expect(ch("Halve the width and double the thickness.")?.map((c) => c.val)).toEqual([{ k: "mul", m: 0.5 }, { k: "mul", m: 2 }]);
    expect(ch("Lengthen the plate by 10 mm and the hole diameter by 2 mm.")?.map((c) => [c.feat, c.prop, c.val])).toEqual([["body", "len", { k: "rel", d: 10 }], ["hole", "dia", { k: "rel", d: 2 }]]);
  });
  it("posun díry a střed desky", () => {
    expect(ch("Shorten by 15 mm and move the hole 5 mm to the right.")?.map((c) => c.val)).toEqual([{ k: "rel", d: -15 }, { k: "move", by: [5, 0] }]);
    expect(ch("Move the hole 10 mm up and 5 mm to the right.")?.map((c) => c.val)).toEqual([{ k: "move", by: [0, 10] }, { k: "move", by: [5, 0] }]);
    expect(ch("Díru přesunout do středu desky.")?.[0].val).toEqual({ k: "center" });
  });
  it("T05: průměr díry s třídou tolerance a starou hodnotou", () => {
    for (const s of ["Otvor uprostřed bude nově Ø42 s tolerancí H7.", "Prostřední díru prosím rozšířit na 42 H7.", "The middle hole should now be 42 mm, tolerance H7.", "Zákazník mění střední díru: místo 40 chce 42 H7."]) {
      const c = ch(s)!;
      expect(c, s).toHaveLength(1);
      expect(c[0], s).toMatchObject({ feat: "hole", prop: "dia", fit: "H7", center: true });
      expect((c[0].val as { v: number }).v, s).toBe(42);
    }
    expect(ch("Customer asks for the central hole at 38 H7 rather than 36.")?.[0].val).toEqual({ k: "abs", v: 38, was: 36 });
  });
  it("popis dílu změnou není; slovo změny bez hodnoty je otevřené", () => {
    expect(parseSentence("Deska 100 × 60 × 12, díra Ø12 skrz v 30; 30.")).toBeNull();
    expect(parseSentence("Středový otvor Ø40 skrz.")).toBeNull();
    expect(parseSentence("Náboj Ø60 nad talířem, celková výška dílu 32.")?.changes ?? []).toEqual([]);
    expect(parseSentence("Díra bude skrz.")).toBeNull();
    expect(parseSentence("Make the hole bigger.")?.open).toEqual(["Make the hole bigger."]);
    expect(parseSentence("Šířku trochu zmenšit.")?.open).toEqual(["Šířku trochu zmenšit."]);
    expect(parseSentence("Díru Ø12 nahradit závitem M10.")).toBeNull(); // závit čte w25a21m/brief-m.ts
  });
});

describe("a21n: kanonický přepis a údaje zadání", () => {
  const B = "Deska 100 × 60 × 12, díra Ø12 skrz v 30; 30.";
  const dims = (t: string[]) => briefFacts(t).tuples.map((x) => x.vals.map((v) => v.v).join("×"));
  const holes = (t: string[]) => briefFacts(t).holes.map((h) => `Ø${h.d}@${h.pos.map((p) => p.join(";")).join(",")}`);
  it("přepis vede na správné údaje zadání", () => {
    expect(dims([`${B} Make the plate three quarters as wide.`])).toEqual(["100×45×12"]);
    expect(holes([`${B} Bohrung 20 % kleiner.`.replace("Deska", "Platte")])).toEqual(["Ø9.6@30;30"]);
    expect(dims([`${B} Délku na 120, šířku na 70 a díru na Ø14.`])).toEqual(["120×70×12"]);
    expect(holes([`${B} Délku na 120, šířku na 70 a díru na Ø14.`])).toEqual(["Ø14@30;30"]);
    expect(dims([`${B} Halve the width and double the thickness.`])).toEqual(["100×30×24"]);
    expect(holes([`${B} Díru přesunout do středu desky.`])).toEqual(["Ø12@50;30"]);
    expect(holes([`${B} Move the hole 10 mm up and 5 mm to the right.`])).toEqual(["Ø12@35;40"]);
    expect(dims([`${B} Tloušťku zmenšit o 33,33 %.`])).toEqual(["100×60×8.0004"]); // dřív „o 33“ mm → 0
  });
  it("doplněk zadání: stará hodnota z dřívějšího zadání, třída tolerance pro kontrolu uložení", () => {
    const T = "Talíř Ø120 × 12. Středový otvor Ø40 skrz. 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90.";
    const f = briefFacts([T, "Otvor uprostřed bude nově Ø42 s tolerancí H7."]);
    expect(f.holes.map((h) => h.d).sort((a, b) => a - b)).toEqual([10, 42]);
    expect(briefN("Otvor uprostřed bude nově Ø42 s tolerancí H7.", [], true)).toBe("Průměr středové díry bude Ø42 H7.");
    expect(briefN("Prostřední díru prosím rozšířit na 42 H7.")).toBe("Průměr středové díry bude 42.");
  });
  it("přepis je idempotentní a věty bez změny nechává beze změny", () => {
    const t = `${B} Make the plate three quarters as wide.`;
    expect(briefN(briefN(t))).toBe(briefN(t));
    expect(briefN(B)).toBe(B);
  });
});
