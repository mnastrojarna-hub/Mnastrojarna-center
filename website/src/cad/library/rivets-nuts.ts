/**
 * Nýty a samojistné matice. Hlava i dřík nýtu jsou rotační profily: dřív se srazily všechny hrany plného dříku a hlava s ním měla
 * společnou jen kružnici, těleso bylo neplatné (LT28-29). Trhací nýt: rozměry ISO 15977:2002, tabulka 1. Matice: DIN 985, ISO 7040:2012
 * (tabulka 1) a ISO 10511:2012 se liší výškou, proto je norma parametr; dřív se pro všechny tři tiše vložila DIN 985.
 */
import { tr } from "../i18n";
import { uid, type Feature, type Vec2 } from "../types";
import { has, length, metric, nums, score } from "./parse-util";
import { METRIC } from "./tables";
import type { Family, ParamSchema, Values } from "./types";
import { chamferAll, cyl, fmt, hexPrism, num, part, revolveProfile, str } from "./util";

const G = "Spojovací materiál";
const pick = (key: string, label: string, opts: readonly string[], def: string, show: (v: string) => string = tr): ParamSchema => ({ key, label: tr(label), kind: "enum", options: opts.map((v) => ({ v, l: show(v) })), default: def });
const lenParam = (def: number): ParamSchema => ({ key: "l", label: tr("Délka l"), kind: "number", min: 2, max: 500, step: 1, unit: "mm", default: def });
const closest = (list: readonly number[], x: number) => list.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));

/** průměr a délka z dotazu „4x8“, „Ø4 l 8“; číslo normy za průměr neplatí */
function sized(q: string, diameters: readonly number[], norms: RegExp): Partial<Values> {
  const n = nums(q.replace(norms, " "));
  const l = length(q) ?? n[1];
  return { ...(n[0] ? { d: String(closest(diameters, n[0])) } : {}), ...(l ? { l } : {}) };
}

/** kulový vrchlík nad z = 0: průměr dk, výška k */
function dome(dk: number, k: number): Vec2[] {
  const R = ((dk * dk) / 4 + k * k) / (2 * k);
  return Array.from({ length: 9 }, (_, i): Vec2 => {
    const x = (dk / 2) * (1 - i / 8);
    return [x, i ? k - (R - Math.sqrt(Math.max(0, R * R - x * x))) : 0];
  });
}

const SOLID = [2, 2.5, 3, 4, 5, 6, 8, 10] as const;
const BLIND_WORDS = ["trhac", "slep", "blind", "pop ", "15977"];
export const rivet: Family = {
  id: "din660",
  name: "Nýt s půlkulatou hlavou",
  group: G,
  icon: "cylinder",
  standards: ["DIN 660", "ISO 1051"],
  keywords: ["nyt", "nyty", "pulkulaty nyt", "rivet", "din 660", "iso 1051"],
  params: [pick("d", "Průměr d", SOLID.map(String), "4", (v) => `Ø${v}`), lenParam(12), pick("grade", "Pevnost / materiál", ["ocel", "hliník", "měď", "A2"], "ocel")],
  parse: (q) => {
    const kw = has(q, "nyt", "rivet", "din 660", "1051");
    if (!kw || has(q, ...BLIND_WORDS)) return null; // trhací nýt je jiná součást
    const values = sized(q, SOLID, /\b(?:din|iso)\s*\d+/g);
    return { values, score: score(kw, (values.d ? 0.2 : 0) + (values.l ? 0.2 : 0)) };
  },
  describe: (v) => `DIN 660 – ${fmt(num(v.d))}×${fmt(num(v.l))} – ${v.grade}`,
  make: (v) => {
    const [d, l, g] = [num(v.d, 4), num(v.l, 12), str(v.grade)];
    const c = Math.min(d * 0.08, l / 4);
    const shank: Vec2[] = [[0, 0], [d / 2, 0], [d / 2, c - l], [d / 2 - c, -l], [0, -l]];
    const material = /hlin/i.test(g) ? "hlinik" : /měď|med/i.test(g) ? "med" : /A2/.test(g) ? "nerez" : "ocel";
    return part(tr("Nýt Ø{0}×{1}", fmt(d), fmt(l)), material, [...revolveProfile(tr("Dřík"), shank), ...revolveProfile("Hlava", [[0, 0], ...dome(1.8 * d, 0.65 * d)], "add")], tr("DIN 660 – {0}×{1} – {2}", fmt(d), fmt(l), g), "#9aa4ad");
  },
};

/** ISO 15977:2002, tabulka 1: dk a k hlavy (největší), dm = Ø trnu (největší) – díra těla je jen zobrazení */
export const BLIND: Record<string, { dk: number; k: number; dm: number }> = { "2.4": { dk: 5, k: 1, dm: 1.55 }, "3": { dk: 6.3, k: 1.3, dm: 2 }, "3.2": { dk: 6.7, k: 1.3, dm: 2 }, "4": { dk: 8.4, k: 1.7, dm: 2.45 }, "4.8": { dk: 10.1, k: 2, dm: 2.95 }, "5": { dk: 10.5, k: 2.1, dm: 2.95 }, "6": { dk: 12.6, k: 2.5, dm: 3.4 }, "6.4": { dk: 13.4, k: 2.7, dm: 3.9 } };
/** průměry od nejmenšího (celá čísla jako klíče objektu řadí JavaScript napřed) */
const BLIND_D = Object.keys(BLIND).sort((a, b) => Number(a) - Number(b));
export const blindRivet: Family = {
  id: "iso15977",
  name: "Trhací nýt s plochou hlavou",
  group: G,
  icon: "cylinder",
  standards: ["ISO 15977", "DIN 7337"],
  keywords: ["trhaci nyt", "slepy nyt", "blind rivet", "pop rivet", "iso 15977"],
  params: [pick("d", "Průměr d", BLIND_D, "4", (v) => `Ø${v}`), lenParam(8)],
  sizes: { key: "d", columns: [{ key: "dk", label: "dk" }, { key: "k", label: "k" }], rows: BLIND_D.map((d) => ({ d, ...BLIND[d] })) },
  parse: (q) => {
    const kw = has(q, "nyt", "rivet", "15977") && has(q, ...BLIND_WORDS, "7337");
    if (!kw) return null;
    const values = sized(q, BLIND_D.map(Number), /\b(?:din|iso)\s*\d+/g);
    return { values, score: score(kw, (values.d ? 0.2 : 0) + (values.l ? 0.2 : 0)) };
  },
  describe: (v) => `ISO 15977 – ${fmt(num(v.d))}×${fmt(num(v.l))} – AlA/St`,
  // tělo bez trnu před roztažením: po snýtování trn z hlavy zmizí a slepá hlava zůstane uvnitř, její tvar norma neurčuje
  make: (v) => {
    const [d, l] = [num(v.d, 4), num(v.l, 8)];
    const { dk, k, dm } = BLIND[String(v.d)] ?? BLIND["4"];
    const body: Vec2[] = [[dm / 2, -l], [d / 2, -l], [d / 2, 0], [dk / 2, 0], [dk / 2, k * 0.35], [dk * 0.3, k], [dm / 2, k]];
    return part(tr("Trhací nýt Ø{0}×{1}", fmt(d), fmt(l)), "hlinik", revolveProfile(tr("Tělo"), body), `ISO 15977 – ${fmt(d)}×${fmt(l)} – AlA/St`, "#9aa4ad");
  },
};

/** celková výška matice h (největší): DIN 985 · ISO 7040:2012 · ISO 10511:2012 */
export const LOCK_H: Record<string, Record<string, number>> = {
  "DIN 985": { M3: 4, M4: 5, M5: 5, M6: 6, M8: 8, M10: 10, M12: 12, M14: 14, M16: 16, M20: 20, M24: 24, M30: 30, M36: 36 },
  "ISO 7040": { M3: 4.5, M4: 6, M5: 6.8, M6: 8, M8: 9.5, M10: 11.9, M12: 14.9, M14: 17, M16: 19.1, M20: 22.8, M24: 27.1, M30: 32.6, M36: 38.9 },
  "ISO 10511": { M3: 3.9, M4: 5, M5: 5, M6: 6, M8: 6.76, M10: 8.56, M12: 10.23, M14: 11.32, M16: 12.42, M20: 14.9, M24: 17.8, M30: 22.2, M36: 25.5 },
};
const NORMS = Object.keys(LOCK_H);
const normOf = (v: Values) => (NORMS.includes(str(v.std)) ? str(v.std) : NORMS[0]);
export const lockNut: Family = {
  id: "din985",
  name: "Pojistná matice s nylonovou vložkou",
  group: G,
  icon: "tube",
  standards: NORMS,
  keywords: ["pojistna matice", "samojistna", "nylonova vlozka", "nyloc", "lock nut", "din 985", "iso 7040", "iso 10511"],
  params: [pick("size", "Závit", Object.keys(LOCK_H["DIN 985"]), "M8", (v) => v), pick("std", "Norma", NORMS, NORMS[0], (v) => v), pick("grade", "Pevnost / materiál", ["8", "10", "A2"], "8", (v) => v)],
  sizes: { key: "size", columns: [{ key: "s", label: "s" }, { key: "h", label: "h" }], rows: Object.entries(LOCK_H["DIN 985"]).map(([size, h]) => ({ size, s: METRIC[size].s, h })) },
  parse: (q) => {
    const kw = has(q, "pojistna matice", "samojist", "nylon", "nyloc", "lock nut", "985", "7040", "10511");
    if (!kw) return null;
    const m = metric(q);
    const n = nums(q.replace(/\b(?:din|iso)\s*\d+/g, " "));
    const size = m && METRIC[m] ? m : !m && n[0] && METRIC[`M${Math.round(n[0])}`] ? `M${Math.round(n[0])}` : undefined;
    const std = NORMS.find((x) => q.includes(x.slice(4).trim()));
    return { values: { ...(size ? { size } : {}), ...(std ? { std } : {}) }, score: score(kw, size ? 0.25 : 0) };
  },
  describe: (v) => `${normOf(v)} – ${v.size} – ${v.grade}`,
  make: (v) => {
    const [size, std] = [str(v.size, "M8"), normOf(v)];
    const m = METRIC[size] ?? METRIC.M8;
    const h = LOCK_H[std][size] ?? m.d;
    const hh = h * 0.65;
    const thread: Feature = { id: uid(), name: `Závit ${size}`, type: "thread", designation: size, position: [0, 0, 0], axis: "Z", length: hh, modeled: false, internal: true }; // bez `internal` šroub v matici nebyl závitový záběr
    // vložka v zamontovaném stavu: šroub si ji roztlačí na svůj průměr (Ø 0,92 d by byl průnik s každým šroubem)
    const features = [...hexPrism("Matice", m.s, hh, 0, "new"), chamferAll(Math.min(0.5, m.p * 0.4)), cyl(tr("Límec vložky"), m.s * 0.95, h - hh, hh, "add"), cyl(tr("Nylonová vložka"), m.d, h - hh + 0.1, hh, "cut"), cyl(tr("Závitová díra"), m.d - 1.0825 * m.p, hh + 2, -1, "cut"), thread];
    return part(tr("Pojistná matice {0}", std === NORMS[0] ? size : `${size} ${std}`), /A2/.test(str(v.grade)) ? "nerez" : "ocel", features, `${std} – ${size} – ${v.grade}`, "#3a3f45");
  },
};
