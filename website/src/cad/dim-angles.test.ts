/**
 * M1-18 (vlna 24, kolo 4, stopa vr2): úhlové položky kontroly úplnosti kót – osa šikmé díry, šikmá rovina, kužel. Čisté funkce
 * bez jádra na neutrální geometrii (klín, čep s kuželem, blok se šikmou dírou): jmenovitý úhel z B-repu, splnění položky podle
 * GEOMETRIE kóty (rameno na prvku, druhé na ose modelu / površce / ose kužele, hodnota odpovídá tělesu) a návrh kóty pro
 * `výkres dokótovat` (ostrý úhel, vyhnutí šipce pomocného pohledu). Navíc lomená náhrada kružnice v pathToEntities.
 */
import { describe, expect, it } from "vitest";
import { angFits, angleValue, angLabel, angNominal, angSuggest, angViews, type AngFact, type AngReq } from "./dim-angles";
import { pathToEntities, type ViewEnt } from "./drawing";
import type { Vec2, Vec3 } from "./types";

/** přední pohled: pohled proti +Y, osa X vpravo, Z nahoru (souřadnice pohledu y dolů = −Z) */
const FRONT = { d: [0, -1, 0] as Vec3, x: [1, 0, 0] as Vec3 };
/** horní pohled: proti −Z – rovina XY */
const TOP = { d: [0, 0, -1] as Vec3, x: [1, 0, 0] as Vec3 };
const L = (a: Vec2, b: Vec2): ViewEnt & { t: "line" } => ({ t: "line", a, b });
const fact = (l1: [Vec2, Vec2], l2: [Vec2, Vec2], value: number): AngFact => ({ i: 0, view: "front", l1, l2, value, tol: "", label: "" });
const view = (ents: ViewEnt[], extra: Record<string, unknown> = {}) => ({ key: "front", x0: -10, y0: -40, w: 120, h: 50, s: 1, cam: FRONT, ents, ...extra });

/** klín: obrys v XZ 0 0 → 80 0 → 80 10 → 40 30 → 0 30, šikmá plocha (40; 30) → (80; 10) */
const WEDGE: ViewEnt[] = [L([0, 0], [80, 0]), L([80, 0], [80, -10]), L([80, -10], [40, -30]), L([40, -30], [0, -30]), L([0, -30], [0, 0])];
const n5 = 1 / Math.sqrt(5);
const PLANE: AngReq = { kind: "plane", p: [60, 0, 20], n: [n5, 0, 2 * n5] };
/** čep: Ø30 (x 0…30) → kužel → Ø16 (x 60…90), osa X */
const CONE: AngReq = { kind: "cone", p: [0, 0, 0], dir: [1, 0, 0], t0: 30, t1: 60, r0: 15, r1: 8 };
const HALF = (Math.atan2(7, 30) * 180) / Math.PI; // 13,134°
const SHAFT: ViewEnt[] = [L([0, -15], [30, -15]), L([30, -15], [60, -8]), L([60, -8], [90, -8]), L([0, 15], [30, 15]), L([30, 15], [60, 8]), L([60, 8], [90, 8]), L([0, -15], [0, 15]), L([30, -15], [30, 15]), L([60, -8], [60, 8]), L([90, -8], [90, 8])];
/** šikmá díra Ø8 v bloku 100 × 60 × 30: vstup (50; 30) na horní ploše, sklon 30° od osy Z (vrtání +X dolů) */
const HDIR: Vec3 = [0.5, 0, -Math.sqrt(3) / 2];
const HOLE: AngReq = { kind: "axis", pts: [[50, 30, 30]], dir: HDIR };
const BLOCK: ViewEnt[] = [L([0, -30], [100, -30]), L([100, -30], [100, 0]), L([100, 0], [0, 0]), L([0, 0], [0, -30])];
const HAXIS: [Vec2, Vec2] = [
  [50 - 0.5 * 4, -30 - 0.866 * 4],
  [50 + 0.5 * 38.6, -30 + 0.866 * 38.6],
];

describe("M1-18: úhel kóty a jmenovitý úhel položky", () => {
  it("angleValue: sektor podle směru k místu kóty (jako angleGeom) – 45° / vrcholový 45° / vedlejší 135°", () => {
    expect(angleValue([0, 0], [10, 0], [0, 0], [10, 10], 22.5)).toBeCloseTo(45, 6);
    expect(angleValue([0, 0], [10, 0], [0, 0], [10, 10], 202.5)).toBeCloseTo(45, 6);
    expect(angleValue([0, 0], [10, 0], [0, 0], [10, 10], 112.5)).toBeCloseTo(135, 6);
    expect(angleValue([0, 0], [10, 0], [0, 5], [10, 5], 45)).toBeNull();
  });

  it("angNominal / angLabel: osa díry od převládající osy (30° od Z), stopa šikmé roviny od bližší osy (26,57° od X), kužel vrcholový 2α", () => {
    expect(angNominal(HOLE).ref).toBe("Z");
    expect(angNominal(HOLE).value).toBeCloseTo(30, 6);
    expect(angNominal(PLANE).ref).toBe("X");
    expect(angNominal(PLANE).value).toBeCloseTo(26.565, 3);
    expect(angNominal(CONE).value).toBeCloseTo(2 * HALF, 6);
    expect(angLabel(PLANE, "F3")).toBe("úhel šikmé plochy F3 – 26,57° od osy X");
    expect(angLabel(CONE, "F3")).toBe("úhel kužele F3 – vrcholový 26,27° (sklon k ose 13,13°)");
    expect(angLabel(HOLE, "Díra 1")).toBe("úhel osy Díra 1 – 30° od osy Z");
  });

  it("angViews: úhel je vidět skutečně jen v pohledu s osou / stopou v rovině pohledu (přední ano, horní ne)", () => {
    const views = [
      { key: "front", x0: 0, y0: 0, w: 1, h: 1, cam: FRONT },
      { key: "top", x0: 0, y0: 0, w: 1, h: 1, cam: TOP },
    ];
    expect(angViews(HOLE, views)).toEqual(["front"]);
    expect(angViews(PLANE, views)).toEqual(["front"]);
    expect(angViews(CONE, views)).toEqual(["front", "top"]);
  });
});

describe("M1-18: kóta položku splní podle geometrie, ne podle čísla", () => {
  it("šikmá rovina: rameno na stopě + rameno ∥ osa X (26,57°) i ∥ osa Z (63,43°) ano; rameno mimo stopu nebo jiná hodnota ne", () => {
    const slope: [Vec2, Vec2] = [[40, -30], [80, -10]];
    expect(angFits(PLANE, fact(slope, [[0, -30], [40, -30]], 26.565), FRONT)).toBe(true);
    expect(angFits(PLANE, fact([[80, 0], [80, -10]], slope, 63.435), FRONT)).toBe(true);
    expect(angFits(PLANE, fact(slope, [[0, -30], [40, -30]], 30), FRONT)).toBe(false); // hodnota neodpovídá tělesu
    expect(angFits(PLANE, fact([[0, -30], [40, -30]], [[0, -30], [0, 0]], 90), FRONT)).toBe(false); // roh mimo šikmou plochu
    expect(angFits(PLANE, fact(slope, [[0, -30], [40, -30]], 26.565), TOP)).toBe(false); // v půdorysu úhel skutečně vidět není
  });

  it("kužel: obě površky = vrcholový 2α, površka + osa = sklon α, površka + čelo = 90° − α; jinak ne", () => {
    const up: [Vec2, Vec2] = [[30, -15], [60, -8]];
    const dn: [Vec2, Vec2] = [[30, 15], [60, 8]];
    expect(angFits(CONE, fact(up, dn, 2 * HALF), FRONT)).toBe(true);
    expect(angFits(CONE, fact(up, [[0, 0], [90, 0]], HALF), FRONT)).toBe(true);
    expect(angFits(CONE, fact(up, [[60, -8], [60, 8]], 90 - HALF), FRONT)).toBe(true);
    expect(angFits(CONE, fact(up, [[0, 0], [90, 0]], 2 * HALF), FRONT)).toBe(false); // vrcholový úhel na ose = chybná kóta
    expect(angFits(CONE, fact([[0, -15], [30, -15]], [[0, 0], [90, 0]], HALF), FRONT)).toBe(false); // rameno na válci, ne na kuželi
  });

  it("osa díry: rameno na ose + rameno ∥ horní plocha (60°) ano; rameno na jiné přímce ne", () => {
    const ax: [Vec2, Vec2] = HAXIS;
    expect(angFits(HOLE, fact(ax, [[0, -30], [100, -30]], 60), FRONT)).toBe(true);
    expect(angFits(HOLE, fact(ax, [[100, -30], [100, 0]], 30), FRONT)).toBe(true);
    expect(angFits(HOLE, fact([[55, -30], [55 + 19, 3.4]], [[0, -30], [100, -30]], 60), FRONT)).toBe(false); // rovnoběžka mimo osu
  });
});

describe("M1-18: návrh úhlové kóty (výkres dokótovat)", () => {
  it("šikmá rovina: rameno na šikmé hraně, druhé na hraně ∥ osa X se společným rohem – ostrý úhel 26,57° (ne vnitřní 153,43°)", () => {
    const s = angSuggest(PLANE, [view(WEDGE)])!;
    expect(s.view).toBe("front");
    // souřadnice agenta (y nahoru): šikmá hrana od rohu (40; 30) → (80; 10); horní hrana zadaná PROTI svému směru (0; 30) → (40; 30)
    // – rameno míří k prodloužení hrany za roh, sektor mezi rameny je ostrý; vazba na hranu zůstává (táž přímka)
    expect(s.l1).toEqual([[40, 30], [80, 10]]);
    expect(s.l2).toEqual([[0, 30], [40, 30]]);
    const u = [s.l1[1][0] - s.l1[0][0], s.l1[1][1] - s.l1[0][1]];
    const w = [s.l2[1][0] - s.l2[0][0], s.l2[1][1] - s.l2[0][1]];
    expect((Math.acos((u[0] * w[0] + u[1] * w[1]) / Math.hypot(u[0], u[1]) / Math.hypot(w[0], w[1])) * 180) / Math.PI).toBeCloseTo(26.565, 2);
  });

  it("kužel: površka nad osou a čerchovaná osa (sklon α, číslo mimo osu), oblouk v polovině površky; bez osy obě površky", () => {
    const axes: [Vec2, Vec2][] = [[[-3, 0], [93, 0]]];
    const s = angSuggest(CONE, [view(SHAFT, { axes })])!;
    expect(s.l1.map((p) => p[1]).every((y) => y > 0)).toBe(true); // horní površka (agent y nahoru)
    expect(s.l2.every((p) => Math.abs(p[1]) < 1e-9)).toBe(true); // osa
    expect(s.r).toBeGreaterThan(30);
    const t = angSuggest(CONE, [view(SHAFT)])!;
    expect(t.l1.some((p) => p[1] > 0) && t.l2.some((p) => p[1] < 0)).toBe(true); // obě površky
  });

  it("osa díry: rameno na ose ven z materiálu; šipka pomocného pohledu v tom sektoru → týž úhel pod plochou (dovnitř), bez křížení", () => {
    const free = angSuggest(HOLE, [view(BLOCK, { axes: [HAXIS] })])!;
    expect(free.view).toBe("front");
    expect(free.l1[1][1]).toBeGreaterThan(free.l1[0][1]); // ven z materiálu = nahoru (agent y nahoru)
    expect(free.l2[1][0]).toBeLessThan(free.l2[0][0]); // hrana plochy vstupu doleva (ostrý sektor nad plochou)
    // šipka pohledu B rovnoběžně s osou vlevo nad plochou (hrot → písmeno)
    const arrows: [Vec2, Vec2][] = [[[44, -33], [35, -48]]];
    const moved = angSuggest(HOLE, [view(BLOCK, { axes: [HAXIS], arrows })])!;
    expect(moved.l1[1][1]).toBeLessThan(moved.l1[0][1]); // dovnitř materiálu = dolů
    expect(moved.l2[1][0]).toBeGreaterThan(moved.l2[0][0]); // hrana doprava – vrcholový sektor, týž úhel 60°
    // bez osy díry v pohledu (rameno by nemělo geometrii) návrh v tom pohledu není
    expect(angSuggest(HOLE, [view(BLOCK)])).toBeNull();
  });
});

describe("M1-18: lomená náhrada kružnice v pohledu (elipsa vstupu šikmé díry v pomocném pohledu podél osy)", () => {
  it("uzavřená lomená čára s vrcholy na kružnici (24 úseků) = kružnice (fit); šestihran zůstane hranami", () => {
    const ring = Array.from({ length: 25 }, (_, k) => [10 + 4 * Math.cos((k * 2 * Math.PI) / 24), 10 + 4 * Math.sin((k * 2 * Math.PI) / 24)]);
    const d = `M ${ring.map((p) => p.map((v) => v.toFixed(5)).join(" ")).join(" L ")}`;
    const e = pathToEntities(d);
    const arcs = e.filter((x) => x.t === "arc");
    expect(arcs).toHaveLength(1);
    expect(arcs[0]).toMatchObject({ t: "arc", fit: true });
    if (arcs[0].t === "arc") {
      expect(arcs[0].r).toBeCloseTo(4, 2);
      expect(arcs[0].c[0]).toBeCloseTo(10, 3);
      expect(Math.abs(arcs[0].da)).toBeCloseTo(2 * Math.PI, 6);
    }
    expect(e.filter((x) => x.t === "line")).toHaveLength(0);
    const hex = Array.from({ length: 7 }, (_, k) => [10 + 4 * Math.cos((k * Math.PI) / 3), 10 + 4 * Math.sin((k * Math.PI) / 3)]);
    const h = pathToEntities(`M ${hex.map((p) => p.map((v) => v.toFixed(5)).join(" ")).join(" L ")}`);
    expect(h.filter((x) => x.t === "arc")).toHaveLength(0);
    expect(h.filter((x) => x.t === "line")).toHaveLength(6);
  });
});
