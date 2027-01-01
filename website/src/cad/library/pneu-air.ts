/** PN28-03 a PN28-04 – úprava vzduchu (díly se skládají za sebe v jednotku), šroubení, ventilky, tlumiče, spojky, vakuum a hadice. Tvary jsou obrysy. */
import { tr } from "../i18n";
import type { Feature, Vec3 } from "../types";
import { has, nums, score } from "./parse-util";
import { THREADS, port, tapPort } from "./pneu-ports";
import { HOSES } from "./pneu-tables";
import type { Family, Values } from "./types";
import { box, cyl, fmt, hexPrism, num, part, str, tube } from "./util";

const G = "Pneumatika a hydraulika" as const;
const GREY = "#c3cad2";
const BRASS = "#c9a46a";
const ONLY = "norma tvar neurčuje, rozměry jsou jen obrys podle závitu";
const threadOf = (q: string, list: string[]): string | undefined => {
  const t = q.match(/(?:^|[^a-z])(?:g|r)\s?(1\/8|1\/4|3\/8|1\/2|3\/4|1)(?![\d/])/)?.[1];
  const k = t ? `G${t}` : /(?:^|[^a-z0-9])m5(?!\d)/.test(q) ? "M5" : undefined;
  return k && list.includes(k) ? k : undefined;
};
const tubeOf = (q: string): string | undefined => {
  const n = nums(q.replace(/g\s?\d\/\d/g, "")).find((x) => HOSES[x]);
  return n ? String(n) : undefined;
};
const threadParam = (list: string[], def: string) => ({ key: "thread", label: tr("Závit"), kind: "enum" as const, options: list.map((k) => ({ v: k, l: k })), default: def });
const tubeParam = (def = "8") => ({ key: "tube", label: tr("Hadice Ø"), kind: "enum" as const, options: Object.keys(HOSES).map((k) => ({ v: k, l: `Ø${k}` })), default: def });
type Kinds = Record<string, { l: () => string; words: string[] }>;
const kindParam = (k: Kinds, def: string) => ({ key: "kind", label: tr("Druh"), kind: "enum" as const, options: Object.entries(k).map(([v, x]) => ({ v, l: x.l() })), default: def });
const kindOf = (k: Kinds, q: string): string | undefined => Object.entries(k).map(([id, x]) => ({ id, n: has(q, ...x.words) })).filter((x) => x.n).sort((a, b) => b.n - a.n)[0]?.id;
const kindIn = (k: Kinds, v: Values, def: string): string => (k[str(v.kind, def)] ? str(v.kind, def) : def);

/** závitová přípojka s obvyklou hloubkou závitu */
const tapped = (id: string, th: string, at: Vec3, out: Vec3, depth = 0.8 * THREADS[th].major): Feature[] => tapPort(id, th, at, out, depth);

// ---------------- úprava vzduchu ----------------
const PREP: Kinds = {
  filter: { l: () => tr("filtr"), words: ["filtr", "filter"] }, regulator: { l: () => tr("regulátor tlaku"), words: ["regulator", "regler", "redukcni ventil", "druckregler"] },
  combo: { l: () => tr("filtr s regulátorem"), words: ["filtr s regulatorem", "filtr-regulator", "filter regulator", "filter-regulator", "filterregler"] },
  oiler: { l: () => tr("maznice"), words: ["maznice", "lubricator", "oler"] }, shut: { l: () => tr("uzavírací ventil"), words: ["uzaviraci ventil", "shut-off valve", "absperrventil"] },
  soft: { l: () => tr("náběhový ventil"), words: ["nabehovy ventil", "soft-start", "soft start", "anfahrventil"] }, split: { l: () => tr("rozbočka"), words: ["rozbocka vzduchu", "rozbocka", "distribution module", "abzweigmodul"] },
};
const AIR = ["G1/8", "G1/4", "G3/8", "G1/2", "G3/4", "G1"];
const prepTitle = (v: Values) => tr("Úprava vzduchu – {0} {1}", PREP[kindIn(PREP, v, "combo")].l(), str(v.thread, "G1/4"));
/** šířka modulu podle závitu – stejná pro všechny druhy, aby šly za sebe */
const AIRW: Record<string, number> = { "G1/8": 40, "G1/4": 45, "G3/8": 60, "G1/2": 65, "G3/4": 90, G1: 95 };
export const airUnit: Family = {
  id: "airUnit",
  name: "Úprava vzduchu (filtr, regulátor, maznice, uzavírací a náběhový ventil)",
  group: G, icon: "pneu", standards: ["ISO 6953-1", "ISO 5782-1"],
  keywords: ["uprava vzduchu", "jednotka upravy vzduchu", "filtr", "regulator tlaku", "maznice", "uzaviraci ventil", "nabehovy ventil", "air preparation", "frl", "wartungseinheit"],
  simple: ONLY,
  params: [kindParam(PREP, "combo"), threadParam(AIR, "G1/4"), { key: "bar", label: tr("Nejvyšší tlak"), kind: "number", min: 1, max: 40, step: 1, unit: "bar", default: 10 }],
  parse: (q) => {
    if (has(q, "olejovy", "oil filter", "pohon", "gear")) return null;
    const k = kindOf(PREP, q);
    const g = has(q, "uprava vzduchu", "jednotka uprav", "air prep", "frl", "wartung");
    if (!g && !k) return null;
    const t = threadOf(q, AIR);
    if (!g && !t && (k === "filter" || k === "regulator")) return { values: { kind: k }, score: 0.45 };
    return { values: { ...(k ? { kind: k } : {}), ...(t ? { thread: t } : {}) }, score: score(1, 0.1 + (t ? 0.15 : 0) + (k ? 0.1 : 0)) };
  },
  describe: prepTitle,
  make: (v) => {
    const k = kindIn(PREP, v, "combo");
    const th = str(v.thread, "G1/4");
    const W = AIRW[th] ?? 45;
    const [h, r] = [0.9 * W, W / 2];
    const f: Feature[] = [box(tr("Těleso"), [W, W, h], [0, 0, 0], "new")];
    if (k === "filter" || k === "combo" || k === "oiler") f.push(cyl(tr("Nádobka"), 0.84 * W, 1.6 * W, -h / 2 - 1.6 * W, "add"), cyl(tr("Vypouštěcí ventil"), 0.25 * W, 0.25 * W, -h / 2 - 1.85 * W, "add"));
    if (k === "regulator" || k === "combo") f.push(cyl(tr("Hlava regulátoru"), 0.8 * W, 0.6 * W, h / 2, "add"), cyl(tr("Otočný knoflík"), 0.9 * W, 0.45 * W, h / 2 + 0.6 * W, "add"));
    if (k === "oiler") f.push(cyl(tr("Kapátko"), 0.45 * W, 0.4 * W, h / 2, "add"));
    if (k === "shut") f.push(cyl(tr("Krk"), 0.3 * W, 0.25 * W, h / 2, "add"), box(tr("Páka"), [1.4 * W, 0.3 * W, 0.15 * W], [0.4 * W, 0, h / 2 + 0.32 * W], "add"));
    if (k === "soft") f.push(box(tr("Cívka"), [0.55 * W, 0.55 * W, 0.8 * W], [0, 0, h / 2 + 0.4 * W], "add"));
    // vstup 1 vlevo, výstup 2 vpravo; boky jsou zároveň dosedací plochy modulu
    f.push(...tapped("1", th, [-r, 0, 0], [-1, 0, 0]), ...tapped("2", th, [r, 0, 0], [1, 0, 0]));
    f.push(port(tr("vstup"), `air ${th}`, "b", [-r, 0, 0], [-1, 0, 0]), port(tr("výstup"), `air ${th}`, "b", [r, 0, 0], [1, 0, 0]));
    if (k === "regulator" || k === "combo") f.push(...tapped(tr("manometr"), "G1/8", [0, -r, 0], [0, -1, 0]));
    if (k === "split") f.push(...tapped("3", th, [0, -r, 0], [0, -1, 0]));
    return part(prepTitle(v), "hlinik", f, `${prepTitle(v)} – ${fmt(num(v.bar, 10))} bar`, GREY);
  },
};
const GAUGES: Record<string, { b: number }> = { 40: { b: 26 }, 50: { b: 28 }, 63: { b: 31 }, 100: { b: 48 } };
const gaugeTitle = (v: Values) => tr("Manometr Ø{0} 0 až {1} bar {2}", str(v.d, "50"), fmt(num(v.bar, 10)), str(v.thread, "G1/4"));
export const gauge: Family = {
  id: "pneuGauge",
  name: "Manometr", group: G, icon: "pneu", standards: ["EN 837-1"], keywords: ["manometr", "tlakomer", "pressure gauge", "manometer"],
  simple: "jmenovité průměry podle normy, tloušťka pouzdra a délka vývodu jsou jen obrys",
  params: [
    { key: "d", label: tr("Jmenovitý průměr"), kind: "enum", options: Object.keys(GAUGES).map((k) => ({ v: k, l: `Ø${k}` })), default: "50" },
    threadParam(["G1/8", "G1/4", "G1/2"], "G1/4"),
    { key: "back", label: tr("Vývod vzadu"), kind: "bool", default: true },
    { key: "bar", label: tr("Rozsah do"), kind: "number", min: 1, max: 400, unit: "bar", default: 10 },
  ],
  parse: (q) => {
    if (!has(q, "manomet", "tlakomer", "pressure gauge")) return null;
    const d = nums(q).find((x) => GAUGES[x]);
    const t = threadOf(q, ["G1/8", "G1/4", "G1/2"]);
    const bar = q.match(/(\d+(?:\.\d+)?)\s?bar/);
    return { values: { ...(d ? { d: String(d) } : {}), ...(t ? { thread: t } : {}), ...(bar ? { bar: Number(bar[1]) } : {}), ...(has(q, "dole", "spodni", "bottom", "unten") ? { back: false } : {}) }, score: score(1, 0.1 + (d ? 0.15 : 0) + (t ? 0.1 : 0)) };
  },
  describe: gaugeTitle,
  make: (v) => {
    const D = num(v.d, 50);
    const g = GAUGES[D] ?? GAUGES[50];
    const th = str(v.thread, "G1/4");
    const t = THREADS[th] ?? THREADS["G1/4"];
    const back = v.back !== false && v.back !== "false";
    const neck = 8;
    const f: Feature[] = back
      ? [cyl(tr("Závit"), t.major, 10 + neck, -10, "new"), ...hexPrism(tr("Šestihran"), t.major + 2, neck, 0, "add"), cyl(tr("Pouzdro"), D, g.b, neck, "add")]
      : [cyl(tr("Závit"), t.major, 10 + neck, -10, "new"), ...hexPrism(tr("Šestihran"), t.major + 2, neck, 0, "add"), cyl(tr("Pouzdro"), D, g.b, -g.b / 2, "add", "Y", [0, neck + D / 2 - 2])];
    return part(gaugeTitle(v), "nerez", [...f, port(tr("závit"), th, "m", [0, 0, 0], [0, 0, -1])], gaugeTitle(v), "#8f99a5");
  },
};
const tankTitle = (v: Values) => tr("Vzdušník {0} l {1}", fmt(num(v.vol, 10)), str(v.thread, "G1/2"));
export const airTank: Family = {
  id: "airTank",
  name: "Vzdušník ležatý", group: G, icon: "pneu", standards: ["EN 286-1"], keywords: ["vzdusnik", "tlakova nadoba", "air receiver", "air tank", "druckluftbehalter"],
  simple: "objem souhlasí se zadáním, stěna a tvar jsou jen obrys; pevnost tlakové nádoby musí doložit výrobce",
  params: [
    { key: "vol", label: tr("Objem"), kind: "number", min: 0.1, max: 500, unit: "l", default: 10 }, { key: "d", label: tr("Vnitřní průměr"), kind: "number", min: 0, max: 800, unit: "mm", default: 0, hint: tr("0 = podle objemu") },
    threadParam(["G1/4", "G3/8", "G1/2", "G3/4", "G1"], "G1/2"),
  ],
  parse: (q) => {
    if (!has(q, "vzdusnik", "tlakova nadoba", "air receiver", "air tank", "druckluftbehalter")) return null;
    const l = q.match(/(\d+(?:\.\d+)?)\s?l\b/);
    const t = threadOf(q, ["G1/4", "G3/8", "G1/2", "G3/4", "G1"]);
    return { values: { ...(l ? { vol: Number(l[1]) } : {}), ...(t ? { thread: t } : {}) }, score: score(1, 0.1 + (l ? 0.2 : 0)) };
  },
  describe: tankTitle,
  make: (v) => {
    const V = Math.max(0.1, num(v.vol, 10)) * 1e6;
    // plášť s rovným vnitřkem a polokulovými dny: V = π r² L + 4/3 π r³, výchozí L = 4 r
    const r = num(v.d) > 0 ? num(v.d) / 2 : Math.cbrt(V / (Math.PI * (4 + 4 / 3)));
    const L = V / (Math.PI * r * r) - (4 / 3) * r;
    if (L < 0) throw new Error(tr("průměr {0} mm je na objem {1} l moc velký – nejvýš {2} mm", fmt(2 * r), fmt(V / 1e6), fmt(2 * Math.cbrt((3 * V) / (4 * Math.PI)))));
    const th = str(v.thread, "G1/2");
    const t = THREADS[th] ?? THREADS["G1/2"];
    const w = Math.max(2, 0.012 * r);
    const ends = (R: number, mode: "add" | "cut"): Feature[] => [-L / 2, L / 2].map((x) => ({ ...cyl(tr("Dno"), 1, 1, 0), type: "sphere", radius: R, position: [x, 0, 0], mode }) as unknown as Feature);
    const boss = 12;
    const top = Math.sqrt(Math.max(0, r * r - (0.6 * t.major) ** 2));
    const at: [string, number][] = L > 4 * t.major ? [["1", -L / 4], ["2", L / 4]] : [["1", 0]];
    return part(tankTitle(v), "ocel", [
      cyl(tr("Plášť"), 2 * (r + w), Math.max(L, 0.01), -Math.max(L, 0.01) / 2, "new", "X", [0, 0]), ...ends(r + w, "add"),
      ...at.map(([, x]) => cyl(tr("Nátrubek"), 1.6 * t.major, r + w + boss, 0, "add", "Z", [x, 0])),
      cyl(tr("Vnitřek"), 2 * r, Math.max(L, 0.01), -Math.max(L, 0.01) / 2, "cut", "X", [0, 0]), ...ends(r, "cut"),
      ...at.flatMap(([id, x]) => tapped(id, th, [x, 0, r + w + boss], [0, 0, 1], r + w + boss - top + 2)),
      port(tr("základ"), "plane", "b", [0, 0, -r - w], [0, 0, -1]),
    ], tankTitle(v), "#5b7fa6");
  },
};
const swTitle = (v: Values) => tr("Tlakový spínač {0} {1}", str(v.thread, "G1/4"), str(v.volt, "24 V DC"));
export const pressureSwitch: Family = {
  id: "pneuSwitch",
  name: "Tlakový spínač", group: G, icon: "pneu", standards: ["obecný obrys"], keywords: ["tlakovy spinac", "tlakove cidlo", "pressure switch", "druckschalter"], simple: ONLY,
  params: [threadParam(["G1/8", "G1/4"], "G1/4"), { key: "volt", label: tr("Napětí"), kind: "enum", options: ["24 V DC", "230 V AC"].map((x) => ({ v: x, l: x })), default: "24 V DC" }],
  parse: (q) => (has(q, "tlakovy spinac", "tlakove cidl", "pressure switch", "druckschalter") ? { values: { ...(threadOf(q, ["G1/8", "G1/4"]) ? { thread: threadOf(q, ["G1/8", "G1/4"])! } : {}) }, score: 0.8 } : null),
  describe: swTitle,
  make: (v) => {
    const th = str(v.thread, "G1/4");
    const t = THREADS[th] ?? THREADS["G1/4"];
    return part(swTitle(v), "hlinik", [cyl(tr("Závit"), t.major, 20, -10, "new"), ...hexPrism(tr("Šestihran"), 27, 10, 0, "add"), cyl(tr("Těleso"), 30, 45, 10, "add"), cyl(tr("Konektor"), 12, 14, 55, "add"), port(tr("závit"), th, "m", [0, 0, 0], [0, 0, -1])], swTitle(v), GREY);
  },
};

// ---------------- drobné díly ----------------
const SMALL = ["M5", "G1/8", "G1/4", "G3/8", "G1/2"];
const FITS: Kinds = {
  elbow: { l: () => tr("úhlové šroubení"), words: ["koleno", "uhlove sroubeni", "elbow", "winkel"] }, tee: { l: () => tr("T šroubení se závitem dole"), words: ["t-kus", "t kus", "t sroubeni", "tee", "t-stuck"] },
  union: { l: () => tr("přímá spojka hadic"), words: ["spojka hadic", "prima spojka", "tube union", "schlauchverbinder"] }, throttle: { l: () => tr("škrticí a zpětný ventil"), words: ["skrtici ventil", "skrtic", "flow control", "throttle", "drossel"] },
};
const fitTitle = (v: Values) => {
  const k = kindIn(FITS, v, "elbow");
  return `${FITS[k].l()} Ø${str(v.tube, "8")}${k === "union" ? "" : ` ${str(v.thread, "G1/8")}`}`;
};
export const tubeFitting: Family = {
  id: "tubeFit",
  name: "Nástrčné šroubení úhlové, T, spojka a škrticí ventil", group: G, icon: "tube", standards: ["ISO 14743"],
  keywords: ["uhlove sroubeni", "koleno nastrcne", "t sroubeni", "spojka hadic", "skrtici ventil", "elbow fitting", "flow control valve", "drosselventil", "winkelverschraubung"],
  simple: "závit a průměr hadice jsou skutečné, těleso je jen obrys; NEOVĚŘENO: hloubka zasunutí hadice",
  params: [kindParam(FITS, "elbow"), tubeParam(), threadParam(SMALL, "G1/8")],
  parse: (q) => {
    const k = kindOf(FITS, q);
    if (!k || ((k === "elbow" || k === "tee") && !has(q, "sroubeni", "nastrcn", "fitting", "push", "verschraub", "hadic", "pneumat"))) return null;
    const [d, t] = [tubeOf(q), threadOf(q, SMALL)];
    return { values: { kind: k, ...(d ? { tube: d } : {}), ...(t ? { thread: t } : {}) }, score: score(1, 0.2 + (d ? 0.1 : 0) + (t ? 0.1 : 0)) };
  },
  describe: fitTitle,
  make: (v) => {
    const k = kindIn(FITS, v, "elbow");
    const d = num(v.tube, 8);
    const th = str(v.thread, "G1/8");
    const t = THREADS[th] ?? THREADS["G1/8"];
    const B = d + 6;
    const arm = 1.6 * d + 10;
    const join = `tube ${d}`;
    let f: Feature[];
    if (k === "union") f = [cyl(tr("Těleso"), B, 2 * arm, -arm, "new"), cyl(tr("Kanál"), 0.65 * d, 2 * arm + 2, -arm - 1, "cut"), ...[-1, 1].map((s) => cyl(tr("Dutina pro hadici"), d + 0.2, arm, s < 0 ? -arm - 1 : 1, "cut")), port("1", join, "f", [0, 0, -arm], [0, 0, -1]), port("2", join, "f", [0, 0, arm], [0, 0, 1])];
    else {
      const hex = 6;
      const z = hex + B / 2;
      const len = Math.max(6, 0.6 * t.major);
      f = [cyl(tr("Závit"), t.major, len + 2, -len, "new"), ...hexPrism(tr("Šestihran"), Math.max(t.major + 2.5, B - 2), hex, 0, "add"), cyl(tr("Těleso"), B, B + (k === "throttle" ? 2 : 0), hex, "add")];
      const arms = k === "tee" ? [1, -1] : [1];
      for (const s of arms) f.push(cyl(tr("Rameno"), B, arm, s < 0 ? -arm : 0, "add", "X", [0, z]));
      if (k === "throttle") f.push(cyl(tr("Škrticí šroub"), 0.6 * B, 0.9 * B, hex + B, "add"));
      for (const [i, s] of arms.entries()) f.push(cyl(tr("Dutina pro hadici"), d + 0.2, 1.3 * d + 1, s < 0 ? -arm - 1 : arm - 1.3 * d, "cut", "X", [0, z]), port(k === "tee" ? `${tr("hadice")} ${i + 1}` : tr("hadice"), join, "f", [s * arm, 0, z], [s, 0, 0]));
      f.push(cyl(tr("Kanál"), 0.5 * Math.min(d, t.major), z + len + 1, -len - 1, "cut"), ...arms.map((s) => cyl(tr("Kanál"), 0.5 * Math.min(d, t.major), arm, s < 0 ? -arm : 0, "cut", "X", [0, z])), port(tr("závit"), th, "m", [0, 0, 0], [0, 0, -1]));
    }
    return part(fitTitle(v), "mosaz", f, fitTitle(v), BRASS);
  },
};
const INL: Kinds = {
  check: { l: () => tr("zpětný ventil"), words: ["zpetny ventil", "check valve", "ruckschlagventil"] }, quick: { l: () => tr("rychloodvětrávací ventil"), words: ["rychloodvetr", "quick exhaust", "schnellentluftung"] },
  drain: { l: () => tr("odvaděč kondenzátu"), words: ["odvadec kondenzatu", "odvod kondenzatu", "condensate drain", "kondensatableiter"] }, ejector: { l: () => tr("vakuový ejektor"), words: ["ejektor", "ejector", "vakuovy"] },
};
const inlTitle = (v: Values) => `${INL[kindIn(INL, v, "check")].l()} ${str(v.thread, "G1/4")}`;
export const inlineValve: Family = {
  id: "pneuInline",
  name: "Zpětný ventil, rychloodvětrání, odvaděč kondenzátu, ejektor", group: G, icon: "pneu", standards: ["obecný obrys"],
  keywords: ["zpetny ventil", "rychloodvetravaci ventil", "odvadec kondenzatu", "ejektor", "check valve", "quick exhaust valve", "vacuum ejector", "ruckschlagventil"], simple: ONLY,
  params: [kindParam(INL, "check"), threadParam(SMALL, "G1/4")],
  parse: (q) => {
    const k = kindOf(INL, q);
    if (!k || has(q, "prisavk", "suction", "skrtic")) return null;
    const t = threadOf(q, SMALL);
    return { values: { kind: k, ...(t ? { thread: t } : {}) }, score: score(1, 0.15 + (t ? 0.15 : 0)) };
  },
  describe: inlTitle,
  make: (v) => {
    const k = kindIn(INL, v, "check");
    const th = str(v.thread, "G1/4");
    const t = THREADS[th] ?? THREADS["G1/4"];
    const [W, L] = [1.7 * t.major + 3, 3.4 * t.major + 6];
    const f: Feature[] = [box(tr("Těleso"), [L, W, W], [0, 0, 0], "new"), ...tapped("1", th, [-L / 2, 0, 0], [-1, 0, 0])];
    if (k !== "drain") f.push(...tapped("2", th, [L / 2, 0, 0], [1, 0, 0]));
    if (k === "quick" || k === "ejector") f.push(...tapped("3", th, [0, 0, -W / 2], [0, 0, -1], 0.5 * t.major));
    if (k === "drain") f.push(cyl(tr("Plovák"), 1.3 * W, 1.6 * W, -2 * W, "add"), cyl(tr("Výpust"), 0.3 * W, 0.4 * W, -2.4 * W, "add"));
    return part(inlTitle(v), "hlinik", f, inlTitle(v), GREY);
  },
};
const siTitle = (v: Values) => tr("Tlumič hluku {0}", str(v.thread, "G1/4"));
export const silencer: Family = {
  id: "pneuSilencer",
  name: "Tlumič hluku", group: G, icon: "pneu", standards: ["obecný obrys"], keywords: ["tlumic hluku", "tlumic vyfuku", "silencer", "schalldampfer"], simple: ONLY,
  params: [threadParam([...SMALL, "G3/4", "G1"], "G1/4")],
  parse: (q) => (has(q, "tlumic hluk", "silencer", "schalldampf") ? { values: { ...(threadOf(q, [...SMALL, "G3/4", "G1"]) ? { thread: threadOf(q, [...SMALL, "G3/4", "G1"])! } : {}) }, score: score(1, 0.2) } : null),
  describe: siTitle,
  make: (v) => {
    const th = str(v.thread, "G1/4");
    const t = THREADS[th] ?? THREADS["G1/4"];
    const len = 0.7 * t.major;
    return part(siTitle(v), "mosaz", [cyl(tr("Závit"), t.major, len + 2, -len, "new"), ...hexPrism(tr("Šestihran"), t.major + 3, 5, 0, "add"), cyl(tr("Vložka"), 0.95 * t.major, 2 * t.major, 5, "add"), cyl(tr("Kanál"), 0.55 * t.major, 1.8 * t.major + len + 6, -len - 1, "cut"), port(tr("závit"), th, "m", [0, 0, 0], [0, 0, -1])], siTitle(v), BRASS);
  },
};
const cpTitle = (v: Values) => `${v.plug ? tr("Vsuvka rychlospojky") : tr("Rychlospojka")} ${str(v.thread, "G1/4")}`;
export const quickCoupling: Family = {
  id: "pneuCoupling",
  name: "Rychlospojka a vsuvka na vzduch", group: G, icon: "tube", standards: ["ISO 6150"], keywords: ["rychlospojka vzduch", "rychlospojka", "vsuvka rychlospojky", "quick coupling", "schnellkupplung"], simple: "vnější tvar je jen obrys; NEOVĚŘENO: profil vsuvky, porovnejte ho s ISO 6150",
  params: [threadParam(["G1/8", "G1/4", "G3/8", "G1/2"], "G1/4"), { key: "plug", label: tr("Vsuvka"), kind: "bool", default: false }],
  parse: (q) => (has(q, "rychlospojk", "quick coupling", "schnellkuppl") ? { values: { ...(threadOf(q, SMALL.slice(1)) ? { thread: threadOf(q, SMALL.slice(1))! } : {}), ...(has(q, "vsuvka", "plug", "nipple", "nippel") ? { plug: true } : {}) }, score: score(1, 0.2) } : null),
  describe: cpTitle,
  make: (v) => {
    const th = str(v.thread, "G1/4");
    const t = THREADS[th] ?? THREADS["G1/4"];
    const plug = v.plug === true || v.plug === "true";
    const body: Feature[] = plug ? [cyl(tr("Vsuvka"), 10, 25, 7, "add"), cyl(tr("Nákružek"), 12, 4, 20, "add")] : [cyl(tr("Těleso"), 22, 18, 7, "add"), cyl(tr("Objímka"), 25, 22, 22, "add"), cyl(tr("Hnízdo"), 12.3, 30, 15, "cut")];
    return part(cpTitle(v), plug ? "ocel" : "mosaz", [cyl(tr("Závit"), t.major, 10, -9, "new"), ...hexPrism(tr("Šestihran"), t.major + 4, 7, 0, "add"), ...body, cyl(tr("Kanál"), 5, 60, -10, "cut"), port(tr("závit"), th, "m", [0, 0, 0], [0, 0, -1]), port(tr("spojka"), "QC", plug ? "m" : "f", [0, 0, plug ? 32 : 44], [0, 0, 1])], cpTitle(v), plug ? "#aab4bf" : BRASS);
  },
};
const cupTitle = (v: Values) => tr("Přísavka Ø{0} {1}", fmt(num(v.d, 30)), str(v.thread, "G1/8"));
export const suctionCup: Family = {
  id: "suctionCup",
  name: "Vakuová přísavka", group: G, icon: "pneu", standards: ["obecný obrys"], keywords: ["prisavka", "vakuova prisavka", "suction cup", "vacuum cup", "saugnapf", "sauger"], simple: ONLY,
  params: [{ key: "d", label: tr("Průměr přísavky"), kind: "number", min: 5, max: 200, unit: "mm", default: 30 }, threadParam(["M5", "G1/8", "G1/4"], "G1/8")],
  parse: (q) => {
    if (!has(q, "prisavk", "suction cup", "vacuum cup", "saugnapf", "sauger")) return null;
    const t = threadOf(q, ["M5", "G1/8", "G1/4"]);
    const d = nums(q.replace(/g\s?\d\/\d|m5\b/g, "")).find((x) => x >= 5 && x <= 200);
    return { values: { ...(d ? { d } : {}), ...(t ? { thread: t } : {}) }, score: score(1, 0.1 + (d ? 0.2 : 0)) };
  },
  describe: cupTitle,
  make: (v) => {
    const D = Math.min(200, Math.max(5, num(v.d, 30)));
    const th = str(v.thread, "G1/8");
    const t = THREADS[th] ?? THREADS["G1/8"];
    const [h, lip] = [0.35 * D + 4, Math.max(0.8, 0.04 * D)];
    const neck = Math.max(t.major + 2, 0.35 * D);
    const cone = (name: string, r1: number, r2: number, height: number, z: number, mode: "add" | "cut"): Feature => ({ ...cyl(name, 1, height, z), type: "cone", radius1: r1, radius2: r2, position: [0, 0, z], mode }) as unknown as Feature;
    // plocha dílu z = 0, závit nahoře
    return part(cupTitle(v), "plast", [
      cyl(tr("Krk"), neck, 8, h - 0.5, "new"), cone(tr("Manžeta"), D / 2, neck / 2, h, 0, "add"), cyl(tr("Závit"), t.major, 9, h + 7, "add"),
      cone(tr("Dutina"), D / 2 - lip, Math.max(0.5, neck / 2 - lip - 1), 0.75 * h, -0.01, "cut"), cyl(tr("Kanál"), 0.45 * t.major, h + 20, -1, "cut"),
      port(tr("závit"), th, "m", [0, 0, h + 7.5], [0, 0, 1]), port(tr("díl"), "plane", "b", [0, 0, 0], [0, 0, -1]),
    ], cupTitle(v), "#3a3f45");
  },
};
const hoseTitle = (v: Values) => tr("Hadice {0}×{1} PU, {2} mm", str(v.tube, "8"), fmt(HOSES[num(v.tube, 8)]?.ID ?? 5), fmt(num(v.l, 500)));
export const pneuHose: Family = {
  id: "pneuHose",
  name: "Pneumatická hadice (rovný kus)", group: G, icon: "tube", standards: ["ISO 14743"], keywords: ["pneumaticka hadice", "hadice pu", "hadice", "pneumatic tube", "pneumatic hose", "pneumatikschlauch"],
  simple: "vnější průměr je podle šroubení; NEOVĚŘENO: vnitřní průměr a nejmenší poloměr ohybu (obvyklé hodnoty)",
  params: [tubeParam(), { key: "l", label: tr("Délka"), kind: "number", min: 5, max: 20000, step: 10, unit: "mm", default: 500 }],
  parse: (q) => {
    if (!has(q, "hadice", "pneumatic tube", "pneumatic hose", "pneumatikschlauch") || has(q, "spojka", "natrubek", "sroubeni", "hydraul")) return null;
    const d = tubeOf(q);
    const l = q.match(/(?:\bl|delka|length|lange)\s*=?\s*(\d+)/);
    return { values: { ...(d ? { tube: d } : {}), ...(l ? { l: Number(l[1]) } : {}) }, score: score(1, 0.1 + (d ? 0.1 : 0) + (l ? 0.1 : 0)) };
  },
  describe: hoseTitle,
  make: (v) => {
    const d = num(v.tube, 8);
    const h = HOSES[d] ?? HOSES[8];
    const l = Math.max(1, num(v.l, 500));
    return part(hoseTitle(v), "plast", [tube(tr("Hadice"), d, h.ID, l, 0, "new"), port("1", `tube ${d}`, "m", [0, 0, 0], [0, 0, -1]), port("2", `tube ${d}`, "m", [0, 0, l], [0, 0, 1])], hoseTitle(v), "#2f6fb0");
  },
};
export const PNEU_AIR: Family[] = [airUnit, gauge, airTank, pressureSwitch, tubeFitting, inlineValve, silencer, quickCoupling, suctionCup, pneuHose];
