/** Řemeny a řemenice: hledání česky / anglicky / německy, označení, druh v kusovníku, osová vzdálenost a srozumitelné chyby. */
import { beforeAll, describe, expect, it } from "vitest";
import { MATERIALS } from "@/lib/mesh-metrics";
import { setLang } from "../i18n";
import { at, beltPath, walk } from "./belt-path";
import { familyById, librarySupply, LIBRARY, makeFromText, makeStandard, search, withDefaults } from "./index";

beforeAll(() => setLang("cs"));
const top = (q: string) => search(q, 1)[0];

/** dotaz → rodina, označení (číslo v kusovníku) */
const CASES: [string, string, string][] = [
  ["řemen", "belt-classic", "A 1250 Lw"],
  ["klínový řemen SPA 1250", "belt-narrow", "SPA 1250 Lw"],
  ["XPB 2000 Lw", "belt-cogged", "XPB 2000 Lw"],
  ["klínový řemen 13x1000", "belt-classic", "13×1000 Li (A)"],
  ["Keilriemen 17x1200", "belt-classic", "17×1200 Li (B)"],
  ["řemen B 60", "belt-classic", "B 60 (17×1524 Li)"],
  ["řemen 3V 500", "belt-narrow", "3V 500"],
  ["v-belt SPZ 1000", "belt-narrow", "SPZ 1000 Lw"],
  ["vroubkovaný řemen AX 1200", "belt-cogged", "AX 1200 Lw"],
  ["oboustranný klínový řemen BB 100", "belt-hex", "BB 100 (2540 mm)"],
  ["násobný klínový řemen 3x SPB 2000", "belt-banded", "3×SPB 2000 Lw"],
  ["variátorový řemen W25 1000", "belt-vario", "W25×1000"],
  ["plochý řemen 50x3", "belt-flat", "Plochý řemen 50×3×1500"],
  ["Flachriemen 40x2x1800", "belt-flat", "Plochý řemen 40×2×1800"],
  ["zubatý řemen", "belt-timing", "HTD 5M-450-15"],
  ["timing belt", "belt-timing", "HTD 5M-450-15"],
  ["Zahnriemen AT10 1000 Breite 32", "belt-timing", "AT10-1000-32"],
  ["ozubený řemen HTD 5M 450 šířka 15", "belt-timing", "HTD 5M-450-15"],
  ["T5-500-15", "belt-timing", "T5-500-15"],
  ["řemen 100 XL 037", "belt-timing", "100 XL 037"],
  ["řemen 124 L 075", "belt-timing", "124 L 075"],
  ["gt2 řemen 200 6", "belt-timing", "2M-200-6"],
  ["oboustranný ozubený řemen T5 590", "belt-timing", "DT5-590-8"],
  ["drážkový řemen 6PK1195", "belt-polyv", "6PK 1195"],
  ["kruhový řemen 6x1000", "belt-round", "Kruhový řemen Ø6×1000"],
  ["článkový řemen A 1500", "belt-link", "A 1500 Lw"],
];
describe("hledání a označení řemenů", () => {
  it.each(CASES)("%s → %s · %s", (q, id, number) => {
    const r = makeFromText(q);
    expect(r?.result.family.id).toBe(id);
    expect(r?.doc.props?.number).toBe(number);
    expect(r?.doc.supply?.kind).toMatch(/standard|buy/);
  });
  it("slova bez rozměru: klínový, drážkový, v-belt, Keilriemen, Flachriemen", () => {
    expect(["klínový řemen", "drážkový řemen", "v-belt", "Keilriemen", "Flachriemen", "plochý řemen", "Zahnriemen"].map((q) => top(q).family.id)).toEqual(["belt-classic", "belt-polyv", "belt-classic", "belt-classic", "belt-flat", "belt-flat", "belt-timing"]);
  });
  it("řemenice a ostatní díly řemen nepřebije", () => {
    const want: [string, string][] = [["řemenice HTD 5M 32 zubů", "htd"], ["klínová řemenice SPA 125", "vpulley"], ["řemenice", "vpulley"], ["ozubená řemenice", "htd"], ["timing pulley", "htd"], ["v-belt pulley", "vpulley"], ["spa 125", "vpulley"], ["řemenice B 200", "vpulley"], ["řemenice AT5 20 zubů", "tpulley"], ["řemenice 6PK 100", "polypulley"], ["plochá řemenice 125x60", "flatpulley"], ["řemenice pro kruhový řemen 6 80", "roundpulley"], ["plochá 40x8", "flat"], ["pero 8x7x40", "din6885"]];
    expect(want.map(([q]) => [q, top(q).family.id])).toEqual(want);
    expect(top("B 60")?.family.id ?? "").not.toMatch(/^belt/);
  });
  it("délka, která není násobek rozteče, se potichu nezmění", () => {
    expect(makeFromText("řemen T5 452")).toBeNull();
    expect(top("řemen T5 452").missing).toMatch(/452/);
    const f = familyById("belt-timing")!;
    expect(() => f.make(withDefaults(f, { profile: "T5", L: 452 }))).toThrow(/není násobek rozteče 5 mm – nejbližší řemeny mají 450 mm \(90 zubů\) a 455 mm \(91 zubů\)/);
  });
});

describe("kusovník a hmotnost", () => {
  it("řemen se kupuje, řemenice vyrábí", () => {
    const g = LIBRARY.filter((f) => f.group === "Řemeny a řemenice");
    expect(g.length).toBe(17);
    for (const f of g) expect(librarySupply(f), f.id).toBe(f.id === "belt-flat" || f.id === "belt-round" || f.id === "belt-link" ? "buy" : f.id.startsWith("belt-") ? "standard" : "make");
  });
  it("materiál řemene má hustotu pryže, ne oceli", () => {
    for (const f of LIBRARY.filter((x) => x.id.startsWith("belt-"))) {
      const m = MATERIALS.find((x) => x.id === makeStandard(f, withDefaults(f, {})).material);
      expect(m?.density, f.id).toBeCloseTo(1.2, 1);
    }
  });
});

describe("dráha řemene", () => {
  it("stejné řemenice: L = 2·C + π·d; různé: obvod po dráze souhlasí", () => {
    expect(beltPath(1000, 100, 100).C).toBeCloseTo((1000 - 100 * Math.PI) / 2, 6);
    const P = beltPath(1250, 125, 250);
    let s = 0;
    for (let i = 0; i < 20000; i++) {
      const [a, b] = [at(P, (i * P.L) / 20000).p, at(P, ((i + 1) * P.L) / 20000).p];
      s += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    expect(s).toBeCloseTo(1250, 2);
    // posun po odsazené čáře přes tečný bod a zpět
    for (const x of [0, P.ends[0] - 1, P.ends[1] - 1, P.ends[2] + 1, P.L - 1]) expect(walk(P, walk(P, x, 5, -2), -5, -2)).toBeCloseTo(x, 5);
  });
  it("krátký řemen = hláška s potřebnou délkou, popis nespadne", () => {
    const f = familyById("belt-narrow")!;
    const v = withDefaults(f, { profile: "SPA", L: 1250, d1: 250, d2: 400 });
    expect(() => f.make(v)).toThrow(/Řemen délky 1250 mm je na řemenice 250 a 400 mm krátký .* Potřebná délka je aspoň \d+ mm/);
    expect(f.describe(v)).toMatch(/osová vzdálenost nevychází/);
  });
});
