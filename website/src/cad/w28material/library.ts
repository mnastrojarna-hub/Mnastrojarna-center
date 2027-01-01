/**
 * NM28-03 až 06: materiálová knihovna – kovy s označením podle norem, plasty, spékané materiály, slinuté karbidy a keramika v jednom
 * seznamu. Hledá se podle kteréhokoli označení; převod na jinou normu je vždy „nejbližší odpovídající“ a řekne, čím se liší.
 * Druh a hustotu určuje program na jednom místě (agent-strict.ts, mass-model.ts), pevnost pro výpočet w28pevnost/material.ts.
 */
import { MATERIALS } from "@/lib/mesh-metrics";
import { materialClass } from "../agent-strict";
import { GRADE_CSV } from "./grades-data";
import { CHEM_CSV, HEAT_CSV, STRENGTH_CSV } from "./metals-data";
import { BEARING_CSV, CARBIDE_CSV, CERAMIC_CSV, PLASTIC_CSV, PMSTRUCT_CSV } from "./others-data";

export const STDS = ["WNr", "EN", "DIN", "CSN", "JIS", "AISI", "UNS", "GOST", "BS", "AFNOR"] as const;
export type Std = (typeof STDS)[number];
export const stdLabel = (s: Std): string => ({ WNr: "W.Nr.", EN: "EN", DIN: "DIN", CSN: "ČSN", JIS: "JIS", AISI: "AISI/SAE/ASTM", UNS: "UNS", GOST: "GOST", BS: "BS", AFNOR: "AFNOR" })[s];

export type PropKey = "rho" | "re" | "rm" | "a" | "E" | "hb" | "hv" | "hra" | "shoreD" | "water" | "tmin" | "tmax" | "tshort" | "melt" | "mu" | "poro" | "crush" | "bend" | "press" | "binder";
/** hodnota nebo rozsah; flag: m = zaručené minimum, t = typická hodnota, x = nejvyšší hodnota */
export type Prop = { k: PropKey; lo: number; hi?: number; atLeast?: true; flag: "m" | "t" | "x"; state?: string; from?: number; to?: number; src: string };
export type Kind = "metal" | "plastic" | "bearing" | "pm" | "carbide" | "ceramic";
export type Chem = { std: string; grade: string; el: Partial<Record<(typeof ELEMENTS)[number], [number, number]>>; src: string };
export type Heat = { norm?: string; soft?: string; harden?: string; temper?: string; extra?: string; weld?: string; cut?: string; hb?: number; hrc?: number; src: string };
export type Mat = {
  id: string; kind: Kind; group: string;
  /** druh materiálu v programu (hustota, rozpočet), když ho označení určuje */
  cls?: string;
  name: string; std: Partial<Record<Std, string[]>>; names: string[];
  props: Prop[]; heat?: Heat; chem: Chem[]; src: string;
};
export const ELEMENTS = ["C", "Si", "Mn", "Cr", "Mo", "Ni", "V", "W"] as const;

const rows = (csv: string): string[][] => csv.split("\n").filter((l) => l.trim()).map((l) => l.split("|").map((x) => x.trim()));
const list = (s: string): string[] => s.split(/,\s+/).map((x) => x.trim()).filter(Boolean);
/** „22-25“, „>50“, „0.2“ → hodnota */
function val(s: string): { lo: number; hi?: number; atLeast?: true } | undefined {
  const m = /^(>)?(-?[\d.]+)(?:-([\d.]+))?$/.exec(s);
  return m ? { lo: Number(m[2]), ...(m[3] ? { hi: Number(m[3]) } : {}), ...(m[1] ? { atLeast: true as const } : {}) } : undefined;
}
const prop = (k: PropKey, s: string | undefined, flag: Prop["flag"], src: string, o: Partial<Prop> = {}): Prop[] => {
  const v = s ? val(s) : undefined;
  return v ? [{ k, ...v, flag, src, ...o }] : [];
};
const range = (s: string): [number, number] => (s.startsWith("<") ? [0, Number(s.slice(1))] : (s.split("-").map(Number) as [number, number]));

function metals(): Mat[] {
  const chem = new Map<string, Chem[]>();
  for (const r of rows(CHEM_CSV)) {
    const [std, grade = ""] = r[1].split(":");
    const el = Object.fromEntries(ELEMENTS.flatMap((e, i) => (r[2 + i] ? [[e, range(r[2 + i])]] : [])));
    for (const k of r[0].split(",")) chem.set(k, [...(chem.get(k) ?? []), { std, grade, el, src: r[10] }]);
  }
  const heat = new Map<string, Heat>();
  for (const r of rows(HEAT_CSV)) for (const k of r[0].split(",")) heat.set(k, { norm: r[1], soft: r[2], harden: r[3], temper: r[4], extra: r[5], weld: r[6], cut: r[7], ...(r[8] ? { hb: Number(r[8]) } : {}), ...(r[9] ? { hrc: Number(r[9]) } : {}), src: r[10] });
  const str = new Map<string, Prop[]>();
  for (const r of rows(STRENGTH_CSV)) {
    const o = { state: r[1], ...(r[2] ? { from: Number(r[2]) } : {}), ...(r[3] ? { to: Number(r[3]) } : {}) };
    const flag = r[9] as "m" | "t";
    const ps = [...prop("re", r[4], flag, r[10], o), ...prop("rm", r[5] && r[6] ? `${r[5]}-${r[6]}` : r[5], flag, r[10], o), ...prop("a", r[7], flag, r[10], o), ...prop("hb", r[8], r[8].includes("-") ? "t" : r[10] === "K" ? "x" : flag, r[10], o)];
    for (const k of r[0].split(",")) str.set(k, [...(str.get(k) ?? []), ...ps]);
  }
  return GRADE_CSV.flatMap(([cls, group, csv]) =>
    rows(csv).map((r): Mat => {
      const std = Object.fromEntries(STDS.flatMap((s, i) => (r[i] ? [[s, s === "EN" && / \(/.test(r[i]) ? r[i].replace(")", "").split(" (") : list(r[i])]] : []))) as Mat["std"];
      const key = std.EN?.[0] ?? std.CSN?.[0] ?? std.WNr?.[0] ?? std.DIN?.[0] ?? "";
      const look = <T,>(m: Map<string, T>): T | undefined => [key, ...(std.EN ?? [])].map((k) => m.get(k)).find(Boolean);
      // šedá litina: číslo v označení EN je zaručená pevnost v tahu (MPa), u tvárné litiny pevnost a tažnost
      const gj = /^EN-GJ([LS])-(\d{3})(?:-(\d+))?/.exec(key);
      const cast: Prop[] = gj ? [...prop("rm", gj[2], "m", "V", { state: "EN" }), ...prop("a", gj[3], "m", "V", { state: "EN" })] : [];
      return { id: std.WNr?.[0] ?? key, kind: "metal", group, cls, name: key, std, names: STDS.flatMap((s) => std[s] ?? []), props: [...(look(str) ?? []), ...cast], heat: look(heat), chem: look(chem) ?? [], src: r[10] };
    }),
  );
}
const cls = (n: string): { cls?: string } => { const c = materialClass(n); return c ? { cls: c } : {}; };
const other = (kind: Kind, group: string, name: string, names: string[], props: Prop[], src: string): Mat => ({ id: name, kind, group, name, std: {}, names: [name, ...names], props, chem: [], src, ...(kind === "plastic" ? cls(name) : {}) });

function others(): Mat[] {
  const T = (r: string[], keys: PropKey[], at: number, src: string) => keys.flatMap((k, i) => prop(k, r[at + i], "t", src));
  return [
    ...rows(PLASTIC_CSV).map((r) => other("plastic", "plasty", r[0], list(r[1]), T(r, ["rho", "water", "re", "a", "E", "shoreD", "tmin", "tmax", "tshort", "melt", "mu"], 2, r[13]), r[13])),
    ...rows(BEARING_CSV).map((r) => other("bearing", r[1] === "b" ? "spékaný bronz na samomazná ložiska" : "spékané železo na samomazná ložiska", r[0], [`-${r[0]}`], [...prop("rho", r[5], "t", "i1"), ...prop("poro", r[2], "m", "i1"), ...prop("crush", r[4] ? `${r[3]}-${r[4]}` : r[3], "m", "i1")], "i1")),
    ...rows(PMSTRUCT_CSV).map((r) => {
      const h = r[0].endsWith("H");
      const o = { state: h ? "H" : "AS" };
      return other("pm", h ? "spékané ocelové díly kalené" : "spékané železné a ocelové díly", r[0], [`-${r[0]}`], [...prop("rho", r[3], "t", "i2"), ...prop(h ? "rm" : "re", r[1], "m", "i2", o), ...prop("rm", r[4], "t", "i2", o), ...prop("re", r[5], "t", "i2", o), ...prop("a", r[6], "t", "i2", o), ...prop("E", r[7] && `${r[7]}000`, "t", "i2", o), ...prop("hv", r[2], "t", "i2", o)], "i2");
    }),
    ...rows(CARBIDE_CSV).map((r) => other("carbide", "slinuté karbidy", `WC-${r[0]} %`, [`WC-Co ${r[0]}`, `HM ${r[0]}`, `slinutý karbid ${r[0]}`, `tvrdokov ${r[0]}`], [...prop("binder", r[0], "t", "hy"), ...prop("rho", r[1], "t", "hy"), ...prop("hv", r[2], "t", "hy"), ...prop("hra", r[3], "t", "hy")], "hy")),
    ...rows(CERAMIC_CSV).map((r) => other("ceramic", "technická keramika", r[0], list(r[1]), [...prop("rho", r[2], "t", r[8]), ...prop("bend", r[3], "t", r[8]), ...prop("press", r[4], "t", r[8]), ...prop("E", r[5].replace(/\d+/g, "$&000"), "t", r[8]), ...prop("hv", r[6], "t", r[8]), ...prop("tmax", r[7], "t", r[8])], r[8])),
  ];
}
let all: Mat[] | null = null;
export const library = (): Mat[] => (all ??= [...metals(), ...others()]);

// ---- hledání ----
const CYR: Record<string, string> = { а: "a", в: "b", е: "e", к: "k", м: "m", н: "h", о: "o", р: "p", с: "c", т: "t", у: "y", х: "x" };
const TRANS: Record<string, string> = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "zh", з: "z", и: "i", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ю: "yu", я: "ya" };
/** „X5CrNi18-10“, „ČSN 11 523“ → porovnatelný tvar bez mezer, diakritiky a oddělovačů */
export const squash = (s: string): string => s.toLowerCase().normalize("NFD").replace(/(?<=[a-z])[̀-ͯ]/g, "").normalize("NFC").replace(/ß/g, "ss").replace(/[\s\-–_.,;:()/"„“·%]/g, "");
const has = /[а-я]/;
const swap = (s: string, t: Record<string, string>) => [...s].map((c) => t[c] ?? c).join("");
/** tvary jednoho označení, podle kterých se dá najít */
function forms(std: Std | undefined, n: string): string[] {
  const q = squash(n);
  const out = [q];
  if (has.test(q)) out.push(swap(q, CYR), swap(q, TRANS), swap(q, { ...TRANS, х: "h", ю: "ju" }), swap(q, { ...TRANS, х: "x" }));
  if (std === "CSN" && /^1\d{4}$/.test(q)) out.push(`4${q}`); // ČSN 41 1523 = 11 523
  if (q.startsWith("enaw")) out.push(q.slice(4), q.slice(2));
  else if (/^engj/.test(q)) out.push(q.slice(2));
  if (std === "AISI" && /^aa\d/.test(q)) out.push(q.slice(2));
  return out;
}
type Idx = { m: Mat; std?: Std; name: string; f: string[] };
let idx: Idx[] | null = null;
const index = (): Idx[] => (idx ??= library().flatMap((m) => (m.kind === "metal" ? STDS.flatMap((std) => (m.std[std] ?? []).map((name) => ({ m, std, name, f: forms(std, name) }))) : m.names.map((name) => ({ m, name, f: forms(undefined, name) })))));

const PREFIX: [RegExp, Std][] = [
  [/^(w\.?\s?-?nr\.?|wst\.?|werkstoff(nummer)?|mat\.?\s?nr\.?)\s*(?=\d)/i, "WNr"],
  [/^(čsn|csn|stn|čssr|cssr)\s*/i, "CSN"],
  [/^(en|din en)\s+(?=\S)/i, "EN"],
  [/^din\s+/i, "DIN"],
  [/^jis\s+/i, "JIS"],
  [/^(aisi|sae|astm|aa)\s+/i, "AISI"],
  [/^uns\s+/i, "UNS"],
  [/^(gost|гост)\s+/i, "GOST"],
  [/^(bs)\s+/i, "BS"],
  [/^(afnor|nf)\s+/i, "AFNOR"],
];
/** název normy ve větě → sloupec */
export function stdOf(word: string): Std | undefined {
  const w = squash(word);
  const M: Record<string, Std> = { wnr: "WNr", werkstoffnummer: "WNr", en: "EN", din: "DIN", csn: "CSN", stn: "CSN", cssr: "CSN", jis: "JIS", aisi: "AISI", sae: "AISI", astm: "AISI", usa: "AISI", uns: "UNS", gost: "GOST", гост: "GOST", bs: "BS", afnor: "AFNOR", nf: "AFNOR" };
  return M[w];
}
export type Hit = { mat: Mat; std?: Std; name: string; exact: boolean; /** část zadání, která je stav (T6, +QT) a v označení není */ state?: string };
const STATE = /(?:[\s\-+/]*(?:\+(?:N|QT|AR|A|AT|M|C|S|SR|P\d+|T\w*)|[\s-]T\d{1,4}|[\s-]H\d{2,3}|[\s-]O|\.\d))$/i;

/** materiály podle označení: nejdřív přesná shoda v kterékoli normě, bez ní začátek nebo část názvu (exact = false) */
export function find(text: string, limit = 30): Hit[] {
  let q = text.trim();
  if (!q) return [];
  let std: Std | undefined;
  for (const [re, s] of PREFIX) if (re.test(q) && q.replace(re, "")) { std = s; q = q.replace(re, ""); break; }
  const exact = (s: string, state?: string): Hit[] => {
    const f = new Set([squash(s), ...(has.test(squash(s)) ? [swap(squash(s), CYR)] : [])]);
    const all = index().filter((i) => i.f.some((x) => f.has(x)));
    const own = all.filter((i) => i.std === std);
    // stejné označení mají různé jakosti: napřed ta, kterou uvádí nejvíc zdrojů a norem
    const known = (m: Mat) => m.src.split(" ").length * 20 + Object.keys(m.std).length;
    return uniq((std && own.length ? own : all).map((i) => ({ mat: i.m, std: i.std, name: i.name, exact: true, ...(state ? { state } : {}) }))).sort((x, y) => known(y.mat) - known(x.mat));
  };
  const a = exact(q);
  if (a.length) return a;
  const st = STATE.exec(q);
  if (st?.index) {
    const b = exact(q.slice(0, st.index), st[0].replace(/^[\s\-/]+/, "").trim());
    if (b.length) return b;
  }
  const s = squash(q);
  if (s.length < 2) return [];
  const part = index().filter((i) => i.f.some((x) => x.includes(s))).sort((x, y) => Number(!x.f.some((z) => z.startsWith(s))) - Number(!y.f.some((z) => z.startsWith(s))));
  return uniq(part.map((i) => ({ mat: i.m, std: i.std, name: i.name, exact: false }))).slice(0, limit);
}
const uniq = (h: Hit[]): Hit[] => h.filter((x, i) => h.findIndex((y) => y.mat === x.mat) === i);

// ---- převod mezi normami ----
export type Equivalent = { from: Hit; to: string[]; /** EN značky, se kterými cílová norma materiál nerozlišuje */ shared: string[]; chem: string[]; sources: number; src: string };
/** nejbližší odpovídající značky v normě `std`; prázdné `to` = údaj nemáme */
export function convertTo(text: string, std: Std): Equivalent[] {
  const hits = find(text).filter((h) => h.exact);
  return hits.map((from) => {
    const to = from.mat.std[std] ?? [];
    const shared = [...new Set(library().filter((m) => m !== from.mat && m.std[std]?.some((x) => to.includes(x))).map((m) => m.name))];
    return { from, to, shared, chem: chemDiff(from.mat, std), sources: from.mat.src.split(" ").length, src: from.mat.src };
  });
}
/** rozdíl složení, má-li knihovna obě značky: „Cr 11–12,5 % proti 11–12 %“ */
function chemDiff(m: Mat, std: Std): string[] {
  const own = m.chem.find((c) => c.std === "EN" || c.std === "DIN");
  const label = { CSN: "ČSN", GOST: "GOST" }[std as string];
  const b = label ? m.chem.find((c) => c.std === label) : undefined;
  if (!own || !b) return [];
  const t = (r?: [number, number]) => (r ? (r[0] ? `${r[0]}–${r[1]}` : `≤ ${r[1]}`) : "");
  return ELEMENTS.flatMap((e) => (own.el[e] && b.el[e] && t(own.el[e]) !== t(b.el[e]) ? [`${e} ${t(b.el[e])} % × ${t(own.el[e])} %`] : []));
}
/** má knihovna složení obou značek? (jinak se shoda složení nedá potvrdit) */
export const chemKnown = (m: Mat, std: Std): boolean => m.chem.some((c) => c.std === (std === "CSN" ? "ČSN" : std)) && m.chem.some((c) => c.std === "EN" || c.std === "DIN");

// ---- vlastnosti ----
/** hodnoty vlastnosti; u kovů s tloušťkou jen platné pro `t` (bez `t` první, nejtenčí) */
export function propsOf(m: Mat, k: PropKey, t?: number): Prop[] {
  const p = m.props.filter((x) => x.k === k);
  return t === undefined ? p : p.filter((x) => t >= (x.from ?? 0) && t <= (x.to ?? Infinity));
}
export type Filter = { k: PropKey; min?: number; max?: number };
/** materiály, které splní všechny podmínky – neznámá hodnota podmínku nesplní */
export const filterBy = (mats: readonly Mat[], f: readonly Filter[]): Mat[] =>
  mats.filter((m) => f.every((c) => propsOf(m, c.k).some((p) => (c.min === undefined || p.lo >= c.min) && (c.max === undefined || (p.hi ?? p.lo) <= c.max && !p.atLeast))));
export const classLabel = (id: string | undefined): string | undefined => MATERIALS.find((x) => x.id === id)?.label;

/** pórovitost spékaného materiálu: hustota nasucho a s olejem (ISO 5755: olej vyplní nejméně 90 % otevřených pórů) */
export function sinter(solid: number, porosity: number, oil = 0.9): { dry: number; oiled: number } | null {
  if (!(solid > 0) || !(porosity >= 0 && porosity < 60) || !(oil > 0 && oil < 2)) return null;
  const dry = solid * (1 - porosity / 100);
  return { dry, oiled: dry + (porosity / 100) * 0.9 * oil };
}

/**
 * Zaručená mez kluzu a pevnost pro výpočet (w28pevnost/material.ts), když značku nezná jeho vlastní tabulka: nejnižší hodnoty
 * ze zadaného stavu, bez stavu ze všech. Typické hodnoty se do výpočtu neberou.
 */
export function guaranteed(designation: string): { re?: number; rm?: number } | undefined {
  const hits = find(designation).filter((h) => h.exact && h.mat.kind === "metal");
  const st = (s?: string) => squash((s ?? "").replace(/^\.\d$/, ""));
  const ps = hits.flatMap((h) => {
    const m = h.mat.props.filter((p) => p.flag === "m");
    const own = st(h.state) ? m.filter((p) => p.state?.split("/").some((x) => squash(x).replace("+", "") === st(h.state).replace("+", ""))) : m;
    return own;
  });
  const min = (k: PropKey) => { const v = ps.filter((p) => p.k === k).map((p) => p.lo); return v.length ? Math.min(...v) : undefined; };
  const [re, rm] = [min("re"), min("rm")];
  return re === undefined && rm === undefined ? undefined : { ...(re === undefined ? {} : { re }), ...(rm === undefined ? {} : { rm }) };
}

/**
 * Nekovový materiál knihovny podle přesného označení: typický modul E pro výpočet. Plněné plasty a PEEK nemají v programu vlastní druh,
 * bez tohoto by výpočet tiše počítal s ocelí nebo s neplněným plastem.
 */
/** druh kovu podle přesného označení v kterékoli normě (SCM440, C45+QT) – pro značky, které materialClass z tvaru nepozná */
export const metalClass = (designation: string): string | undefined => {
  const h = find(designation).find((x) => x.exact);
  return h?.mat.kind === "metal" ? h.mat.cls : undefined;
};
export function nonMetal(designation: string): { E?: number } | undefined {
  const h = find(designation).find((x) => x.exact);
  return h && h.mat.kind !== "metal" ? { E: propsOf(h.mat, "E")[0]?.lo } : undefined;
}
