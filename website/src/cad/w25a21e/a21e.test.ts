/**
 * Vlna 25 kolo 8 (A21, stopa a21e): čisté funkce – jednotka m, palcový průměr díry, čísla bez jednotky v zadání s
 * jednotkami, EN polohy „at 15,15“, počet slovem, průměr za číslem („6.6 dia“), poloměr díry „R4“, roztečná kružnice
 * „na Ø216“, „?“ jen u části kóty. Syntetická zadání, žádná data zákazníka.
 */
import { describe, expect, it } from "vitest";
import { briefToMm } from "../w25a21d/brief-units";
import { briefNormalize } from "../w25a21d/brief-normalize";
import { briefFacts, briefNumbers } from "../w25a21/brief-facts";
import { enBrief } from "./brief-en";
import { partLabel, partOf, markPart } from "./dim-part";
import { parseDimSourceLine } from "../dim-source";
import { drillDir, drilledFromViewer } from "./hole-side";
import { rimTop, stockDoc } from "./hole-rim";
import { rebindStaleHoleDims } from "./stale-hole-dims";
import { clearPart } from "./dim-part";
import { noteStyle } from "../drawing-notes-rules";
import type { DrawingAnnotation, Feature } from "../types";

describe("A21 kolo 8: jednotky", () => {
  it("m → mm (× 1000), mm zůstává, M8 není metr", () => {
    expect(briefToMm("Deska 0,2 × 0,1 × 0,01 m").text).toBe("Deska 200 × 100 × 10 mm");
    expect(briefNumbers("Deska 0,2 × 0,1 × 0,01 m")).toEqual([200, 100, 10]);
    expect(briefNumbers("Tyč 1,2 metru × Ø0,02 m")).toEqual([1200, 20]);
    expect(briefToMm("Deska 80 × 50 × 10 mm").text).toBe("Deska 80 × 50 × 10 mm");
    expect(briefToMm("závit M8 hloubka 10").text).toBe("závit M8 hloubka 10");
    expect(briefFacts(["Deska 0,2 × 0,1 × 0,01 m"]).units).toMatch(/m → mm \(× 1000\): 0,2 → 200/);
  });
  it("palcový průměr díry „Ø0,25 in skrz“ se převede; „in the middle“ / „in X direction“ je předložka", () => {
    expect(briefNumbers("Deska 4 × 2 × 0,5 in, díra Ø0,25 in skrz uprostřed")).toEqual([101.6, 50.8, 12.7, 6.35]);
    expect(briefFacts(["Deska 4 × 2 × 0,5 in, díra Ø0,25 in skrz uprostřed"]).holes.map((h) => [h.d, h.center])).toEqual([[6.35, true]]);
    expect(briefNumbers("Plate 80 x 50 x 12 mm, hole dia 8 in the middle")).toEqual([80, 50, 12, 8]);
    expect(briefToMm("3x at 10 in X direction").text).toBe("3x at 10 in X direction");
  });
  it("číslo bez jednotky v zadání s jednotkami = nejasné: dva výklady, otázka – nikdy tiše mm", () => {
    const n = briefNormalize("Deska 8 × 5 × 1 cm, díra Ø8 skrz v 20; 20");
    expect(n.bare).toEqual(["8", "20", "20"]);
    expect(n.alts?.[0]).toEqual({ unit: "cm", text: "Deska 80 × 50 × 10 mm, díra Ø80 skrz v 200; 200" });
    const f = briefFacts(["Deska 8 × 5 × 1 cm, díra Ø8 skrz v 20; 20"]);
    expect(f.variants).toHaveLength(2);
    expect(f.unitQ).toEqual([{ unit: "cm", nums: ["8", "20"] }]);
    // vše s jednotkou / věta „rozměry v cm“ / jen mm – nic nejasného
    expect(briefNormalize("Deska 8 × 5 × 1 cm, díra Ø0,8 cm skrz v 2; 2 cm").bare).toBeUndefined();
    expect(briefNormalize("Rozměry v cm: deska 8 × 5 × 1, díra Ø0,8 v 2; 2").bare).toBeUndefined();
    expect(briefNormalize("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20").bare).toBeUndefined();
    // počty, úhly, závit, norma nejsou délky
    expect(briefNormalize("Kotouč Ø8 × 2 cm, 4× Ø1 cm skrz, první pod úhlem 45°, M6, ISO 2768-mK").bare).toBeUndefined();
  });
});

describe("A21 kolo 8: EN / R / roztečná kružnice", () => {
  it("„two 6.6 dia through holes at 15,15 and 85,15“ = 2× Ø6,6 v 15; 15 a 85; 15", () => {
    expect(enBrief("two 6.6 dia through holes at 15,15 and 85,15")).toBe("2× Ø6.6 through holes at 15; 15 and 85; 15");
    const f = briefFacts(["Plate 100 x 60 x 8 mm, two 6.6 dia through holes at 15,15 and 85,15"]);
    expect(f.holes.map((h) => [h.d, h.n, h.pos, h.through])).toEqual([[6.6, 2, [[15, 15], [85, 15]], true]]);
    expect(briefFacts(["Plate 80 x 50 x 10, hole dia 8 through at 20,20"]).holes.map((h) => [h.d, h.pos])).toEqual([[8, [[20, 20]]]]);
    // „ten otvor“ (česky) není deset
    expect(enBrief("ten otvor Ø8")).toBe("ten otvor Ø8");
    expect(enBrief("zwei Bohrungen Ø6")).toBe("2 Bohrungen Ø6");
  });
  it("„díra R4“ = Ø8; zaoblení R ve větě díry a „na r 108“ ne", () => {
    expect(briefFacts(["Deska 80 × 50 × 10, díra R4 skrz v 20; 20"]).holes.map((h) => [h.d, h.pos])).toEqual([[8, [[20, 20]]]]);
    expect(briefFacts(["Deska, díra skrz v 20; 20, zaoblení R2"]).holes).toEqual([]);
  });
  it("„16× Ø8 skrz na Ø216 (první 105,926; 21,070)“ = roztečná kružnice r 108 a úhel první díry", () => {
    const f = briefFacts(["Kolo: 16× Ø8 skrz na Ø216 (první 105,926; 21,070); 2× Ø6 H7 hloubka 10 na Ø60"]);
    expect(f.holes.map((h) => [h.d, h.n, h.pcr, h.pos.length, Math.round((h.ang ?? -1) * 100) / 100])).toEqual([[8, 16, 108, 0, 11.25], [6, 2, 30, 0, -1]]);
    // jediná díra „na Ø40“ (bez počtu) zůstává průměrem
    expect(briefFacts(["Deska, díra Ø8 skrz"]).holes[0].pcr).toBeUndefined();
  });
});

describe("R23 kolo 8: „?“ jen u části kóty", () => {
  it("parser: doplní zákazník poloha / tolerance / tolerance polohy; EN / DE; jiné slovo = chyba", () => {
    expect(parseDimSourceLine("kóta a14 doplní zákazník poloha")).toEqual({ op: "set", ann: "a14", src: "customer", note: "", part: "pos" });
    expect(parseDimSourceLine("kóta a14 doplní zákazník tolerance polohy")).toMatchObject({ part: "pos" });
    expect(parseDimSourceLine("kóta a14 doplní zákazník tolerance")).toMatchObject({ part: "tol" });
    expect(parseDimSourceLine("dim a3 customer position")).toMatchObject({ part: "pos" });
    expect(parseDimSourceLine("maß a3 kunde toleranz")).toMatchObject({ part: "tol" });
    expect(parseDimSourceLine("kóta a14 doplní zákazník")).toEqual({ op: "set", ann: "a14", src: "customer", note: "" });
    expect(() => parseDimSourceLine("kóta a14 doplní zákazník barva")).toThrow();
    expect(partOf(["zákazník"])).toBeNull();
  });
  it("text: „2× Ø6 H7 ↧10“ → poloha „… (poloha?)“, tolerance „Ø6 H7?“; bez tolerance „Ø6 ±?“; hodnota bez „?“", () => {
    expect(partLabel("2× Ø6 H7 ↧10", "pos")).toBe("2× Ø6 H7 ↧10 (poloha?)");
    expect(partLabel("2× Ø6 H7 ↧10", "tol")).toBe("2× Ø6 H7? ↧10");
    expect(partLabel("2× Ø6 ↧10", "tol")).toBe("2× Ø6 ±? ↧10");
    expect(partLabel("2× Ø6? H7 ↧10", "pos")).toBe("2× Ø6 H7 ↧10 (poloha?)");
    const c = { type: "callout", id: "c1", lines: ["2× Ø6 H7 ↧10"] } as unknown as DrawingAnnotation;
    const m = markPart(c, "pos", true) as Extract<DrawingAnnotation, { type: "callout" }>;
    expect(m.lines[0]).toBe("2× Ø6 H7 ↧10 (poloha?)");
    expect((markPart(m, "pos", false) as typeof m).lines[0]).toBe("2× Ø6 H7 ↧10");
  });
});

describe("díra shora do čela se zubením", () => {
  it("směr vrtání a strana pohledu: shora dolů = od pozorovatele pohledu shora; flip = zespodu", () => {
    const h = { type: "hole", axis: "Z", flip: false } as unknown as Extract<Feature, { type: "hole" }>;
    expect(drillDir(h)).toEqual([-0, -0, -1]);
    expect(drilledFromViewer(h, [0, 0, 1])).toBe(true);
    expect(drilledFromViewer({ ...h, flip: true }, [0, 0, 1])).toBe(false);
  });
  it("obvod díry: rovná plocha = povrch v ose; drážka v ose = nerovný obvod (textured)", () => {
    // povrch: z = 70 kromě drážky |y| < 2 (z = 67)
    const top = (_m: unknown, _a: string, _u: number, v: number) => (Math.abs(v) < 2 ? 67 : 70);
    const flat = (_m: unknown, _a: string) => 70;
    expect(rimTop(null, "Z", 30, 0, 3, top)).toEqual({ h: 70, axisH: 67, textured: true });
    expect(rimTop(null, "Z", 30, 0, 3, flat)).toEqual({ h: 70, axisH: 70, textured: false });
  });
  it("těleso bez odebírajících prvků: řezy, díry a jejich pole potlačené, přidané prvky a jejich pole zůstanou", () => {
    const fs = [
      { id: "r", type: "revolve", mode: "new" },
      { id: "c", type: "extrude", mode: "cut" },
      { id: "p", type: "pattern", featureId: "c" },
      { id: "h", type: "hole" },
      { id: "a", type: "extrude", mode: "add" },
      { id: "q", type: "pattern", featureId: "a" },
    ] as unknown as Feature[];
    expect(stockDoc({ features: fs }).features.map((f) => `${f.id}${f.suppressed ? "-" : "+"}`)).toEqual(["r+", "c-", "p-", "h-", "a+", "q+"]);
  });
});

describe("A21 kolo 8: kóta smazané díry a „?“ celé kóty", () => {
  const dim = { id: "d1", view: "top", type: "dim", kind: "diameter", c: [30, 0], r: 3, ang: -45, offset: 8, fref: [{ f: "old", d: [0, 0] }], prefix: "2× ", tolerance: { kind: "fit", code: "H7" } } as unknown as DrawingAnnotation;
  const co = { id: "c1", view: "top", type: "callout", auto: "hole:new", tip: [32.121, -2.121], at: [120, -90], lines: ["2× Ø6 ↧10"] } as unknown as DrawingAnnotation;
  it("kóta Ø smazané díry na kružnici nové díry → převázána, nový popis vypnut", () => {
    const fx = rebindStaleHoleDims({ features: [{ id: "new" }] as unknown as Feature[] }, [dim, co])!;
    expect(fx.off).toEqual(["hole:new"]);
    expect(fx.anns.map((a) => a.id)).toEqual(["d1"]);
    expect((fx.anns[0] as unknown as { fref: { f: string }[] }).fref[0].f).toBe("new");
    expect(fx.moved[0].label).toBe("2× Ø6");
  });
  it("živý prvek, jiný průměr nebo jiné místo → beze změny", () => {
    expect(rebindStaleHoleDims({ features: [{ id: "new" }, { id: "old" }] as unknown as Feature[] }, [dim, co])).toBeNull();
    expect(rebindStaleHoleDims({ features: [{ id: "new" }] as unknown as Feature[] }, [dim, { ...co, lines: ["2× Ø8 ↧10"] } as DrawingAnnotation])).toBeNull();
    expect(rebindStaleHoleDims({ features: [{ id: "new" }] as unknown as Feature[] }, [dim, { ...co, tip: [60, 0] } as DrawingAnnotation])).toBeNull();
  });
  it("clearPart nechá „?“ celé kóty, smaže jen značku části", () => {
    expect((clearPart({ ...dim, suffix: "?" } as DrawingAnnotation) as { suffix?: string }).suffix).toBe("?");
    expect((clearPart({ ...dim, suffix: " (poloha?)" } as DrawingAnnotation) as { suffix?: string }).suffix).toBeUndefined();
    expect((clearPart({ ...co, lines: ["2× Ø6? ↧10"] } as DrawingAnnotation) as { lines: string[] }).lines[0]).toBe("2× Ø6? ↧10");
  });
});

describe("A21 kolo 8: „?“ kóty k potvrzení není konec věty", () => {
  it("popis díry s „(poloha?)“ / „±?“ / „H7?“ na konci projde, věta s otazníkem ne", () => {
    expect(noteStyle("2× Ø6 skrz (poloha?)")).toBeNull();
    expect(noteStyle("2× Ø6 skrz ±?")).toBeNull();
    expect(noteStyle("2× Ø6 skrz H7?")).toBeNull();
    expect(noteStyle("je to opravdu dobře?")).not.toBeNull();
  });
});
