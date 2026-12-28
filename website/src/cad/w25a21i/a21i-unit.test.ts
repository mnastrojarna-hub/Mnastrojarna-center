/**
 * Vlna 25 kolo 12 (A21, stopa a21i): čisté funkce bez jádra – relativní posun díry, srovnávací tvar, další díra bez Ø,
 * změna materiálu, pojmenovaný prvek bez nativní podpory. Syntetické texty, žádná data zákazníka.
 */
import { describe, expect, it } from "vitest";
import { relMove } from "./brief-relmove";
import { comparativeChanges } from "./brief-compar";
import { currentMaterials } from "./brief-material-change";
import { namedFeatures, namedVerdict } from "./brief-named";
import { briefFacts } from "../w25a21/brief-facts";
import { materialFindings } from "../w25a21f/brief-material";
import { moveChanges } from "../w25a21g/brief-general";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

describe("a21i: relativní posun díry", () => {
  it.each([
    ["Díru posunout o 10 mm doprava.", [10, 0]],
    ["Díru posunout o 10 mm doleva.", [-10, 0]],
    ["Move the hole 15 mm to the right.", [15, 0]],
    ["Shift the hole by 10 mm in +Y.", [0, 10]],
    ["Bohrung um 10 mm nach oben verschieben.", [0, 10]],
    ["Die Bohrung wird um 5 mm nach links versetzt.", [-5, 0]],
    ["Díru posunout o 5 mm ve směru −X.", [-5, 0]],
    ["Shift the hole down by 10 mm.", [0, -10]],
  ])("%s → %j", (s, by) => {
    expect(relMove(fold(s))).toEqual({ by });
  });
  it("bez směru / dva směry = nejasné (by null); bez velikosti = není relativní posun", () => {
    expect(relMove(fold("Díru posunout o 10 mm."))).toEqual({ by: null });
    expect(relMove(fold("Díru posunout o 10 mm doprava a nahoru."))).toEqual({ by: null });
    expect(relMove(fold("Díru posunout doprava."))).toBeNull();
  });
  it("posun se přepočte proti původní poloze ze zadání; nejasný směr = otázka R23 a poloha se nevynucuje", () => {
    const f = briefFacts(["Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Díru posunout o 10 mm doprava."]);
    expect(f.holes.map((h) => h.pos)).toEqual([[[30, 20]]]);
    const q = briefFacts(["Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Díru posunout o 10 mm."]);
    expect(q.holes.map((h) => h.pos)).toEqual([[]]);
    expect(q.setQ?.join(" ")).toMatch(/jednoznačný směr posunu/);
    // absolutní posun „na 30; 25“ beze změny chování (kolo 10)
    expect(moveChanges("Díru posunout na 30; 25.")[0].by).toBeUndefined();
  });
});

describe("a21i: srovnávací tvar a navýšit o", () => {
  it("„o 5 mm širší“, „5 mm breiter“, „5 mm wider“, „o 10 mm kratší“", () => {
    expect(comparativeChanges("x", fold("Desku udělat o 5 mm širší.")).map((x) => [x.c.what, x.c.rel])).toEqual([["width", 5]]);
    expect(comparativeChanges("x", fold("Die Platte wird 5 mm breiter.")).map((x) => [x.c.what, x.c.rel])).toEqual([["width", 5]]);
    expect(comparativeChanges("x", fold("Make it 5 mm wider.")).map((x) => [x.c.what, x.c.rel])).toEqual([["width", 5]]);
    expect(comparativeChanges("x", fold("Deska bude o 10 mm kratší.")).map((x) => [x.c.what, x.c.rel])).toEqual([["len", -10]]);
    // posun prvku „o 10 mm výš“ není změna rozměru tělesa
    expect(comparativeChanges("x", fold("Move the hole 10 mm higher."))).toEqual([]);
  });
  it("„Tloušťku navýšit o 2 mm“ → obálka 80 × 50 × 12", () => {
    const f = briefFacts(["Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Tloušťku navýšit o 2 mm."]);
    expect(f.tuples.map((t) => t.vals.map((v) => v.v))).toEqual([[80, 50, 12]]);
  });
});

describe("a21i: další díra bez průměru", () => {
  it.each([
    "Plate 80 x 50 x 10, through hole Ø8 at 20; 20. Add a second identical hole at 60; 20.",
    "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Přidat druhou stejnou díru v 60; 20.",
    "Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Eine weitere gleiche Bohrung bei 60; 20.",
  ])("%s → 2× Ø8 v 20; 20 a 60; 20", (t) => {
    const f = briefFacts([t]);
    expect(f.holes.map((h) => [h.d, h.n, h.through, h.pos])).toEqual([[8, 2, true, [[20, 20], [60, 20]]]]);
  });
  it("víc skupin děr – nejasné, díra nevznikne (zůstane nepřečtená věta → K POTVRZENÍ)", () => {
    const f = briefFacts(["Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20, díra Ø6 skrz v 40; 20. Přidat další díru v 60; 20."]);
    expect(f.holes.map((h) => [h.d, h.n])).toEqual([[8, 1], [6, 1]]);
  });
});

describe("a21i: změna materiálu", () => {
  it.each([
    ["Deska 80 × 50 × 10, materiál S235. Materiál nově AlMg3.", ["AlMg3"]],
    ["Platte 80 × 50 × 10, Werkstoff S235. Werkstoff ändert sich auf 1.4301.", ["1.4301"]],
    ["Plate 80 x 50 x 10, material S235. Material changed to AlMg3.", ["AlMg3"]],
    ["Plate 80 x 50 x 10, material S235; use 1.4301 instead.", ["1.4301"]],
    ["Platte 80 × 50 × 10, Werkstoff S235. Neu: 1.4301 statt S235.", ["1.4301"]],
    ["Deska 90 × 60 × 12 z oceli S355. Místo S355 použít 1.4301.", ["1.4301"]],
  ])("%s → %j", (t, want) => {
    expect(currentMaterials([t])).toEqual(want);
  });
  it("bez věty změny = null (čte se jako dřív); model se starým materiálem = NESHODA", () => {
    expect(currentMaterials(["Deska 80 × 50 × 10, materiál S235, díra Ø8 skrz v 20; 20."])).toBeNull();
    expect(materialFindings(["Deska 80 × 50 × 10, materiál S235. Materiál nově AlMg3."], { material: "ocel", materialName: "S235" }).map((x) => x.kind)).toEqual(["mismatch"]);
    expect(materialFindings(["Deska 80 × 50 × 10, materiál S235. Materiál nově AlMg3."], { material: "hlinik", materialName: "AlMg3" })).toEqual([]);
  });
});

describe("a21i: pojmenovaný prvek, který MNCAD nativně nemá", () => {
  it("Hirth, drážkování, rýhování, Kerbverzahnung, knurl, Woodruff", () => {
    expect(namedFeatures(["Hirth: 36 drážek, profil trojúhelník šířky 6 a hloubky 3 na čele náboje."])).toEqual(["Hirth"]);
    expect(namedFeatures(["Hřídel Ø30 × 60, evolventní drážkování DIN 5480 na konci."])).toEqual(["evolventní drážkování", "DIN 5480"]);
    expect(namedFeatures(["Válec Ø20 × 30, rýhování RAA 1 na plášti."])).toEqual(["rýhování"]);
    expect(namedFeatures(["Welle Ø30 × 60 mit Kerbverzahnung am Ende."])).toEqual(["Kerbverzahnung"]);
    expect(namedFeatures(["Knob Ø20 x 15 with a diamond knurl."])).toEqual(["knurl"]);
    expect(namedFeatures(["Shaft Ø20 with a Woodruff key seat."])).toEqual(["Woodruff"]);
  });
  it("drážkování DIN 5480: s prvkem v modelu bez otevřeného bodu, bez něj rada s příkazem; rovnoboké drážkování dál nemá", () => {
    const run = (text: string, features: unknown[]) => {
      const v = { open: [] as string[], pending: 0 };
      namedVerdict(v as never, [text], { features } as never);
      return v.open;
    };
    const spline = { id: "a", name: "D", type: "ext", ext: "gear.spline", data: {} };
    expect(run("Hřídel s evolventním drážkováním DIN 5480 – W 30 × 1,25 × 30 × 22.", [spline])).toEqual([]);
    expect(run("Hřídel s evolventním drážkováním DIN 5480 – W 30 × 1,25 × 30 × 22.", []).join()).toContain("kolo drážkování");
    expect(run("Hřídel s rovnobokým drážkováním ISO 14.", [spline]).length).toBeGreaterThan(0);
    expect(run("Hřídel s rýhováním.", [spline]).join()).toContain("nativně nemá");
  });
  it("zápor a výslovný souhlas se zjednodušenou náhradou otevřený bod nedávají; spline křivka není drážkování", () => {
    expect(namedFeatures(["Válec Ø20 × 30, bez rýhování."])).toEqual([]);
    expect(namedFeatures(["Disc Ø80 x 10, no knurl."])).toEqual([]);
    expect(namedFeatures(["Kotouč Ø80 × 10, Hirth 24 zubů – zjednodušená náhrada drážkami stačí."])).toEqual([]);
    expect(namedFeatures(["Obrys podle spline křivky přes body (0,0) (10,5)."])).toEqual([]);
  });
});
