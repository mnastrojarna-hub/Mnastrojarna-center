/** Vlna 27 (RZ27) – zadání tvaru: druhy tvarů, jejich parametry, společné parametry plechu a kontrola vstupu. Bez OCCT. */
import { tr } from "../i18n";

export const SHAPES = ["valec", "kuzel", "trychtyr", "vystredny", "ctverec", "prechod", "koleno", "odbocka", "kalhoty", "koule", "vaza"] as const;
export type ShapeId = (typeof SHAPES)[number];
export type Method = "gore" | "band" | "spin";
export type ProfKind = "circle" | "rect" | "ellipse" | "poly";

/** data prvku `sheet.shape`: druh tvaru + parametry (plochý JSON) */
export type ShapeData = { shape: ShapeId } & Record<string, unknown>;

export type PDef = { key: string; label: string; unit: "mm" | "°" | ""; def: number; min: number; max: number; int?: boolean; hint?: string };
export type EDef = { key: string; label: string; def: string; options: { v: string; l: string }[]; hint?: string };

const P = (key: string, label: string, def: number, min: number, max: number, unit: PDef["unit"] = "mm", o: Partial<PDef> = {}): PDef => ({ key, label, def, min, max, unit, ...o });
const MAX = 20000;

export const shapeLabel = (s: ShapeId): string =>
  ({
    valec: tr("Válec (i šikmo seříznutý)"),
    kuzel: tr("Kužel"),
    trychtyr: tr("Trychtýř"),
    vystredny: tr("Výstředný kužel"),
    ctverec: tr("Čtverec na kruh"),
    prechod: tr("Přechod dvou tvarů"),
    koleno: tr("Koleno ze segmentů"),
    odbocka: tr("Odbočka trubky"),
    kalhoty: tr("Kalhotový kus"),
    koule: tr("Koule"),
    vaza: tr("Váza podle průměrů"),
  })[s];

/** číselné rozměry tvaru v pořadí, jak je zadává klempíř */
export function shapeParams(s: ShapeId): PDef[] {
  const h = (label = tr("Výška"), def = 300) => P("h", label, def, 0.1, MAX);
  switch (s) {
    case "valec":
      return [P("d", tr("Průměr"), 200, 1, MAX), h(tr("Výška v ose"), 300), P("cut", tr("Šikmý řez nahoře"), 0, -80, 80, "°"), P("cut2", tr("Šikmý řez dole"), 0, -80, 80, "°")];
    case "kuzel":
      return [P("d1", tr("Průměr dole"), 400, 0, MAX), P("d2", tr("Průměr nahoře"), 200, 0, MAX), h()];
    case "trychtyr":
      return [P("d1", tr("Velký průměr"), 300, 1, MAX), P("d2", tr("Průměr hrdla"), 60, 1, MAX), h(tr("Výška kužele"), 200), P("h2", tr("Délka hrdla"), 80, 0.1, MAX)];
    case "vystredny":
      return [P("d1", tr("Průměr dole"), 400, 1, MAX), P("d2", tr("Průměr nahoře"), 200, 0, MAX), h(), P("e", tr("Posun horního středu"), 100, -MAX, MAX)];
    case "ctverec":
      return [P("a", tr("Šířka dole"), 300, 1, MAX), P("b", tr("Hloubka dole"), 300, 1, MAX), P("d", tr("Průměr nahoře"), 200, 1, MAX), h(), P("e", tr("Posun kruhu do šířky"), 0, -MAX, MAX), P("ey", tr("Posun kruhu do hloubky"), 0, -MAX, MAX), P("r", tr("Zaoblení rohů"), 0, 0, MAX)];
    case "prechod":
      return [
        P("a", tr("Šířka dole"), 400, 1, MAX), P("b", tr("Hloubka dole"), 250, 1, MAX), P("r", tr("Zaoblení rohů dole"), 0, 0, MAX), P("n1", tr("Počet stran dole"), 6, 3, 24, "", { int: true }), P("rot", tr("Natočení dole"), 0, -360, 360, "°"),
        P("a2", tr("Šířka nahoře"), 200, 1, MAX), P("b2", tr("Hloubka nahoře"), 200, 1, MAX), P("r2", tr("Zaoblení rohů nahoře"), 0, 0, MAX), P("n2", tr("Počet stran nahoře"), 6, 3, 24, "", { int: true }), P("rot2", tr("Natočení nahoře"), 0, -360, 360, "°"),
        h(), P("e", tr("Posun vršku do šířky"), 0, -MAX, MAX), P("ey", tr("Posun vršku do hloubky"), 0, -MAX, MAX), P("cut", tr("Sklon vršku"), 0, -80, 80, "°"),
      ];
    case "koleno":
      return [P("d", tr("Průměr trubky"), 200, 1, MAX), P("ang", tr("Úhel kolena"), 90, 1, 180, "°"), P("rs", tr("Poloměr osy kolena"), 300, 1, MAX), P("seg", tr("Počet segmentů"), 5, 2, 40, "", { int: true, hint: tr("včetně obou krajních – ty jsou poloviční") }), P("h2", tr("Rovný konec navíc"), 0, 0, MAX)];
    case "odbocka":
      return [P("d1", tr("Průměr hlavní trubky"), 250, 1, MAX), P("l", tr("Délka hlavní trubky"), 500, 1, MAX), P("d2", tr("Průměr odbočky"), 150, 1, MAX), P("h", tr("Délka odbočky od osy"), 300, 1, MAX), P("ang", tr("Úhel odbočky"), 90, 15, 165, "°"), P("e", tr("Odbočka mimo osu"), 0, -MAX, MAX)];
    case "kalhoty":
      return [P("d1", tr("Průměr vstupu"), 300, 1, MAX), P("d2", tr("Průměr výstupů"), 180, 1, MAX), P("a", tr("Rozteč os výstupů"), 360, 1, MAX), h(tr("Výška"), 350)];
    case "koule":
      return [P("d", tr("Průměr koule"), 300, 1, MAX), P("c1", tr("Otvor dole"), 0, 0, MAX), P("c2", tr("Otvor nahoře"), 0, 0, MAX, "mm", { hint: tr("otvor stejný jako průměr = polokoule") })];
    case "vaza":
      return [];
  }
}

const profOptions = () => [{ v: "circle", l: tr("Kruh") }, { v: "rect", l: tr("Obdélník") }, { v: "ellipse", l: tr("Ovál (elipsa)") }, { v: "poly", l: tr("Mnohoúhelník") }];
/** volby tvaru (mimo čísla) */
export function shapeChoices(s: ShapeId): EDef[] {
  const method: EDef = { key: "method", label: tr("Z čeho tvar složit"), def: s === "koule" ? "gore" : "band", options: [{ v: "gore", l: tr("Svislé dílky") }, { v: "band", l: tr("Vodorovné pásy") }, { v: "spin", l: tr("Kruhový přístřih") }] };
  if (s === "koule") return [method];
  if (s === "vaza") return [{ key: "curve", label: tr("Mezi průměry"), def: "smooth", options: [{ v: "smooth", l: tr("Plynule") }, { v: "line", l: tr("Rovně") }] }, method];
  if (s === "prechod") return [{ key: "p1", label: tr("Tvar dole"), def: "rect", options: profOptions() }, { key: "p2", label: tr("Tvar nahoře"), def: "circle", options: profOptions() }];
  return [];
}
/** které rozměry přechodu patří ke zvoleným profilům */
export function paramUsed(data: Record<string, unknown>, key: string): boolean {
  if (data.shape !== "prechod") return true;
  const of = (kind: unknown, k: string) => (k === "b" ? kind === "rect" || kind === "ellipse" : k === "r" ? kind === "rect" : k === "n" ? kind === "poly" : k === "rot" ? kind !== "circle" : true);
  const m = /^(a|b|r|n1|rot)$/.exec(key);
  if (m) return of(data.p1, key === "n1" ? "n" : key);
  const u = /^(a2|b2|r2|n2|rot2)$/.exec(key);
  return u ? of(data.p2, key === "n2" ? "n" : key.replace("2", "")) : true;
}

/** plech, šev a tabule – společné všem tvarům */
export const commonParams = (): PDef[] => [
  P("t", tr("Tloušťka plechu"), 1, 0.05, 50),
  P("k", tr("K faktor"), 0.5, 0, 1, "", { hint: tr("neutrální osa: 0,5 = střed tloušťky, ostrý ohyb 0,3–0,45") }),
  P("seamW", tr("Šířka přídavku na šev"), 10, 0, 500),
  P("seamAngle", tr("Poloha švu"), 0, -360, 360, "°"),
  P("parts", tr("Rozdělit po obvodu na kusů"), 1, 1, 24, "", { int: true }),
  P("lines", tr("Čar stáčení po obvodu"), 12, 4, 96, "", { int: true }),
  P("sheetW", tr("Tabule – délka"), 2000, 10, MAX),
  P("sheetH", tr("Tabule – šířka"), 1000, 10, MAX),
];
export const commonChoices = (): EDef[] => [
  { key: "ref", label: tr("Zadané rozměry jsou"), def: "outer", options: [{ v: "outer", l: tr("Vnější") }, { v: "mid", l: tr("Střední") }, { v: "inner", l: tr("Vnitřní") }] },
  { key: "seam", label: tr("Šev"), def: "butt", options: [{ v: "butt", l: tr("Natupo") }, { v: "lap", l: tr("Přeplátování") }, { v: "lock", l: tr("Zámek") }] },
  { key: "seamPos", label: tr("Kde má být šev"), def: "auto", options: [{ v: "auto", l: tr("Navrhnout") }, { v: "angle", l: tr("Podle úhlu") }] },
];
/** dílky u tvarů zakřivených dvěma směry: počet (0 = navrhnout podle odchylky) a povolená odchylka */
export const roundParams = (): PDef[] => [P("n", tr("Počet dílků"), 8, 0, 200, "", { int: true, hint: tr("0 = navrhne program podle povolené odchylky") }), P("tol", tr("Povolená odchylka od tvaru"), 2, 0.01, 500)];

export const isRound = (s: ShapeId) => s === "koule" || s === "vaza";
export const DEFAULT_POINTS = "0 120; 80 200; 180 140; 240 90; 280 130";

/** všechny číselné parametry tvaru */
export const allParams = (s: ShapeId): PDef[] => [...shapeParams(s), ...(isRound(s) ? roundParams() : []), ...commonParams()];
export const allChoices = (s: ShapeId): EDef[] => [...shapeChoices(s), ...commonChoices()];

/** výchozí data tvaru */
export function defaults(s: ShapeId): ShapeData {
  const d: ShapeData = { shape: s };
  for (const p of allParams(s)) d[p.key] = p.def;
  for (const c of allChoices(s)) d[c.key] = c.def;
  if (s === "ctverec" || s === "prechod") d.lines = 24;
  if (s === "vaza") {
    d.points = DEFAULT_POINTS;
    d.n = 0;
  }
  return d;
}

/** tabulka „výška průměr; výška průměr“ (čárka i tečka v čísle) → [výška, průměr][] */
export function parsePoints(v: unknown): [number, number][] {
  if (Array.isArray(v)) return v.map((p) => [Number(p?.[0]), Number(p?.[1])]);
  const s = String(v ?? "").trim();
  if (!s) return [];
  return s.split(/[;\n|]+/).filter((x) => x.trim()).map((row) => {
    const m = row.trim().split(/[\s:×x]+/i).filter(Boolean).map((x) => Number(x.replace(/mm$/i, "").replace(",", ".")));
    if (m.length !== 2 || !m.every(Number.isFinite)) throw new Error(tr("Tabulka průměrů: řádek „{0}“ nerozumím – pište výšku a průměr, řádky oddělte středníkem (0 120; 80 200)", row.trim()));
    return [m[0], m[1]];
  });
}
export const pointsText = (p: [number, number][]) => p.map(([h, d]) => `${h} ${d}`).join("; ");

export type Clean = { shape: ShapeId; p: Record<string, number>; c: Record<string, string>; points: [number, number][] };

/** zkontroluje a doplní data prvku; nesmysl = srozumitelná chyba, nic se tiše neopravuje */
export function clean(data: Record<string, unknown>): Clean {
  const s = data.shape as ShapeId;
  if (!SHAPES.includes(s)) throw new Error(tr("Neznámý tvar „{0}“. Tvary: {1}", String(data.shape ?? ""), SHAPES.join(", ")));
  const p: Record<string, number> = {};
  const c: Record<string, string> = {};
  const def = defaults(s);
  for (const d of allParams(s)) {
    const raw = data[d.key] ?? def[d.key];
    const v = typeof raw === "string" ? Number(raw.trim().replace(",", ".")) : Number(raw);
    if (!Number.isFinite(v)) throw new Error(tr("{0}: „{1}“ není číslo", d.label, String(raw)));
    if (v < d.min || v > d.max) throw new Error(tr("{0} musí být {1} až {2} {3} (zadáno {4})", d.label, fmt(d.min), fmt(d.max), d.unit, fmt(v)).replace(/\s+\(/, " ("));
    if (d.int && !Number.isInteger(v)) throw new Error(tr("{0} musí být celé číslo (zadáno {1})", d.label, fmt(v)));
    p[d.key] = v;
  }
  for (const d of allChoices(s)) {
    const v = String(data[d.key] ?? def[d.key]);
    if (!d.options.some((o) => o.v === v)) throw new Error(tr("{0}: neznámá volba „{1}“ ({2})", d.label, v, d.options.map((o) => o.v).join(", ")));
    c[d.key] = v;
  }
  return { shape: s, p, c, points: s === "vaza" ? parsePoints(data.points ?? def.points) : [] };
}

export const fmt = (n: number, d = 2) => (Math.abs(n) < 0.5 * 10 ** -d ? 0 : Math.round(n * 10 ** d) / 10 ** d).toString().replace(".", ",");
