/**
 * Klínové řemeny: klasické (DIN 2215), úzké (DIN 7753-1 a palcové), s vroubkováním, oboustranné šestihranné, násobné se společným
 * hřbetem a článkové. Řemen je natažený kolem dvou řemenic; osová vzdálenost se dopočítá z délky. Ostatní druhy: belts2.ts, belts-timing.ts.
 */
import { tr } from "../i18n";
import { beltPath } from "./belt-path";
import { isBelt, isOpen, noWheels, openParam, otherKind, wheelParams, wheels } from "./belt-parse";
import { axisText, bandedSection, beltDoc, topOffset, vSection, wheelD, type BeltSpec } from "./belt-shape";
import { inSeries, V_BANDED, V_CLASSIC, V_COGGED, V_HEX, V_NARROW, type VProfile } from "./belt-tables";
import type { Family, ParamSchema, Values } from "./types";
import { bool, fmt, num, str } from "./util";

const IN = 25.4;
const lkParam: ParamSchema = { key: "lk", label: tr("Druh délky"), kind: "enum", options: [{ v: "Lw", l: tr("Lw / Ld výpočtová") }, { v: "Li", l: tr("Li vnitřní") }, { v: "La", l: tr("La vnější") }], default: "Lw", hint: tr("klasické řemeny se v milimetrech značí i vnitřní délkou (13×1000 Li), úzké výpočtovou; palcové 3V / 5V / 8V vnější") };
const lenParam = (d: number): ParamSchema => ({ key: "L", label: tr("Délka řemene"), kind: "number", min: 50, max: 20000, step: 1, unit: "mm", default: d });

/** výpočtová délka (u palcových vnější) ze zadané délky a jejího druhu */
export const refLength = (p: VProfile, v: Values): number => num(v.L) + (!p.bd ? (v.lk === "Li" ? p.li : 0) : v.lk === "Li" ? p.li : v.lk === "La" ? -p.dl : 0);

/** označení jako na řemeni: „SPA 1250 Lw“, „B 60 (17×1524 Li)“, „13×1000 Li (A)“, „3V 500“ */
export function vName(profile: string, p: VProfile, v: Values): string {
  const L = num(v.L);
  if (!p.bd) return Math.abs(L / 2.54 - Math.round(L / 2.54)) < 0.25 && v.lk !== "Li" ? `${profile} ${Math.round(L / 2.54)}` : `${profile} ${fmt(L)} ${v.lk === "Li" ? "Li" : "La"}`;
  if (v.lk !== "Li") return `${profile} ${fmt(L)} ${v.lk === "La" ? "La" : "Lw"}`;
  const inch = L / IN;
  if (p.inch && Math.abs(inch - Math.round(inch)) < 0.03) return `${profile} ${Math.round(inch)} (${fmt(p.b)}×${fmt(L)} Li)`;
  return /^\d/.test(profile) ? `${profile}×${fmt(L)} Li` : p.inch && !/X$/.test(profile) ? `${fmt(p.b)}×${fmt(L)} Li (${profile})` : `${profile} ${fmt(L)} Li`;
}
/** „délka mimo běžnou řadu“ jen u profilů, jejichž řadu známe, a u délky výpočtové */
const offSeries = (p: VProfile, v: Values) => (inSeries(p.lens, num(v.L)) === false && (v.lk !== "Li" && (v.lk !== "La" || !p.bd)) ? ` – ${tr("délka mimo běžnou řadu")}` : "");

/** profil a délka z textu: „spa 1250“, „13x1000“, „b 60“ (palce), „17x11x1000“, „3v 500“ */
export function parseV(tab: Record<string, VProfile>, q0: string, own = ""): { values: Partial<Values>; hits: number; missing?: string } {
  const q = noWheels(q0);
  const values: Partial<Values> = { ...wheels(q0, "d"), ...(isOpen(q0) ? { open: true } : {}) };
  const names = Object.entries(tab).flatMap(([k, p]) => [[k, k], ...(p.alt ? [[p.alt, k]] : [])]).sort((a, b) => b[0].length - a[0].length);
  const N = "(\\d{2,5}(?:\\.\\d+)?)";
  for (const [word, k] of names) {
    const w = word.toLowerCase().replace(".", "\\.");
    const p = tab[k];
    // číselný profil potřebuje „x“ (13x1000), písmenný stačí s mezerou (SPA 1250, A60)
    const m = q.match(new RegExp(/^\d+$/.test(word) ? `(?:^|[^\\d.])${w}\\s?x\\s?(?:\\d{1,2}(?:\\.\\d)?\\s?x\\s?)?${N}` : `(?:^|[^a-z\\d])${own}${w}(?:[\\s-]?(?:x\\s?)?${N})?(?![a-z\\d])`)) ?? q.match(new RegExp(/^\d+$/.test(word) ? "$^" : `(?:^|[^a-z\\d])${own}${w}[\\s-]?${N}(?=\\s?(?:lw|ld|la|li|mm)(?![a-z]))`));
    if (!m) continue;
    values.profile = k;
    if (!m[1]) return { values, hits: 1 };
    const n = Number(m[1]);
    const kind = (q.match(/(?:\d|\s)(lw|ld|la|li)(?![a-z])/) ?? [])[1];
    values.L = n;
    if (!p.bd && n < 1000 && !kind && !/mm/.test(q)) Object.assign(values, { L: Math.round(n * 254) / 100, lk: "La" });
    else if (!p.bd) values.lk = kind === "li" ? "Li" : "La";
    else if (p.inch && n < 400 && !/^\d+$/.test(word) && !kind) Object.assign(values, { L: Math.round(n * 254) / 10, lk: "Li" });
    else values.lk = kind === "li" ? "Li" : kind === "la" ? "La" : kind || !/^\d+$/.test(word) ? "Lw" : "Li";
    return { values, hits: 2 };
  }
  return { values, hits: 0 };
}

const spec = (v: Values, tab: Record<string, VProfile>, name: string): BeltSpec => {
  const k = str(v.profile);
  const p = tab[k];
  if (!p) throw new Error(tr("Neznámý profil řemene „{0}“.", k));
  const L = refLength(p, v);
  const to = topOffset(p.b, p.bd, p.dl);
  return { name: tr(name, vName(k, p, v)), number: vName(k, p, v) + (bool(v.open) ? ` ${tr("otevřený")}` : ""), section: vSection(p.b, p.h, p.u, to), L, d1: wheelD(v, 1, L, p.dmin), d2: wheelD(v, 2, L, p.dmin), open: bool(v.open), gap: 2 * to };
};
/** popis s rozměrem, řemenicemi a dopočítanou osovou vzdáleností */
export const describeBelt = (o: () => BeltSpec, size: string, tail = ""): string => {
  const s = o();
  return s.open ? `${s.name} – ${size} – ${tr("otevřený")}${tail}` : `${s.name} – ${size} – ${tr("řemenice {0}/{1}", fmt(s.d1), fmt(s.d2))} – ${axisText(() => beltPath(s.L, s.d1, s.d2, s.gap))}${tail}`;
};
const vSizes = (tab: Record<string, VProfile>) => ({
  key: "profile",
  columns: [{ key: "profile", label: tr("Profil") }, { key: "alt", label: tr("Jinak") }, { key: "b", label: tr("Šířka b") }, { key: "h", label: tr("Výška h") }, { key: "bd", label: tr("Výpočtová šířka bd") }, { key: "li", label: "Lw − Li" }, { key: "dl", label: "La − Lw" }, { key: "dmin", label: tr("Nejmenší řemenice") }],
  rows: Object.entries(tab).map(([profile, p]) => ({ profile, alt: p.alt ?? "", b: p.b, h: p.h, bd: p.bd || "–", li: p.li, dl: p.dl, dmin: p.dmin })),
});
const profileParam = (tab: Record<string, { b?: number; h?: number; alt?: string }>, d: string): ParamSchema => ({ key: "profile", label: tr("Profil"), kind: "enum", options: Object.entries(tab).map(([k, p]) => ({ v: k, l: `${k}${p.alt ? ` / ${p.alt}` : ""}${p.b ? ` – ${fmt(p.b)}×${fmt(p.h!)}` : ""}` })), default: d });

type VDef = { id: string; name: string; item: string; tab: Record<string, VProfile>; d: string; L: number; standards: string[]; keywords: string[]; base: number; own: (keyof typeof import("./belt-parse").KIND)[]; simple?: string; notch?: boolean; /** slovo druhu je nutné */ word?: RegExp; lk?: string };
function vFamily(o: VDef): Family {
  const make = (v: Values): BeltSpec => {
    const s = spec(v, o.tab, o.item);
    const p = o.tab[str(v.profile)];
    const u = topOffset(p.b, p.bd, p.dl) - p.h;
    // vroubky: rozteč asi výška řemene, hloubka asi čtvrtina výšky (tvar je firemní)
    return o.notch ? { ...s, notch: { u, r: p.h * 0.25, p: p.h, w: p.b } } : s;
  };
  return {
    id: o.id, name: o.name, group: "Řemeny a řemenice", icon: "settings", supply: "standard", standards: o.standards, keywords: o.keywords,
    params: [profileParam(o.tab, o.d), lenParam(o.L), ...(o.lk ? [{ ...lkParam, default: o.lk } as ParamSchema] : [lkParam]), ...wheelParams("d"), openParam],
    sizes: vSizes(o.tab),
    parse: (q) => {
      if (!isBelt(q) || otherKind(q, ...o.own) || (o.word && !o.word.test(q))) return null;
      const r = parseV(o.tab, q);
      return { values: r.values, score: Math.min(1, o.base + r.hits * 0.2), ...(r.missing ? { missing: r.missing } : {}) };
    },
    describe: (v) => describeBelt(() => make(v), `${fmt(o.tab[str(v.profile)].b)}×${fmt(o.tab[str(v.profile)].h)}`, offSeries(o.tab[str(v.profile)], v)),
    make: (v) => beltDoc(make(v)),
    ...(o.simple ? { simple: o.simple } : {}),
  };
}

export const classicBelt = vFamily({ id: "belt-classic", name: "Klínový řemen klasický", item: "Klínový řemen {0}", tab: V_CLASSIC, d: "A", L: 1250, standards: ["DIN 2215", "ISO 4184"], keywords: ["remen", "klinovy remen", "v-belt", "v belt", "keilriemen", "belt", "klasicky"], base: 0.55, own: ["v"] });
export const narrowBelt = vFamily({ id: "belt-narrow", name: "Klínový řemen úzký", item: "Klínový řemen {0}", tab: V_NARROW, d: "SPA", L: 1250, standards: ["DIN 7753-1", "ISO 4184"], keywords: ["remen", "uzky klinovy remen", "wedge belt", "v-belt", "schmalkeilriemen", "spz", "spa", "spb", "spc", "3v", "5v", "8v"], base: 0.5, own: ["v"] });
export const coggedBelt = vFamily({ id: "belt-cogged", name: "Klínový řemen s otevřeným bokem a vroubkováním", item: "Klínový řemen {0}", tab: V_COGGED, d: "XPA", L: 1250, standards: ["DIN 7753-1", "ISO 4184"], keywords: ["vroubkovany remen", "otevreny bok", "cogged v-belt", "raw edge", "flankenoffen", "xpz", "xpa", "xpb", "xpc", "ax", "bx"], base: 0.45, own: ["v", "cogged"], notch: true, simple: "vroubky řemene mají přibližný tvar a rozteč" });
export const linkBelt = vFamily({ id: "belt-link", name: "Článkový klínový řemen", item: "Článkový klínový řemen {0}", tab: { Z: V_CLASSIC.Z, A: V_CLASSIC.A, B: V_CLASSIC.B, C: V_CLASSIC.C, D: V_CLASSIC.D }, d: "A", L: 1250, standards: ["DIN 2215"], keywords: ["clankovy remen", "link belt", "gliederkeilriemen"], base: 0.6, own: ["v", "link"], word: /clankov|(?:^|[^a-z])link|gliederkeil/, simple: "články řemene nejsou vymodelované, těleso má plný průřez podle DIN 2215" });
linkBelt.supply = "buy";

/** oboustranný šestihranný: délka v ose průřezu, značí se v palcích */
const hexSpec = (v: Values): BeltSpec => {
  const k = str(v.profile, "AA");
  const p = V_HEX[k];
  const L = num(v.L);
  const side = p.b / 2 - (p.h / 2) * Math.tan(Math.PI / 9); // boky 40°
  const code = Math.round(L / IN);
  const name = Math.abs(L / IN - code) < 0.03 ? `${k} ${code} (${fmt(L)} mm)` : `${k} ${fmt(L)} mm`;
  // v drážce sedí nejširším místem nad výpočtovou čarou řemenice; průměry se proto zadávají na ose řemene
  return { name: tr("Oboustranný klínový řemen {0}", name), number: name + (bool(v.open) ? ` ${tr("otevřený")}` : ""), section: [[0, -p.b / 2], [p.h / 2, -side], [p.h / 2, side], [0, p.b / 2], [-p.h / 2, side], [-p.h / 2, -side]], L, d1: wheelD(v, 1, L, p.dmin), d2: wheelD(v, 2, L, p.dmin), open: bool(v.open), gap: 2 };
};
export const hexBelt: Family = {
  id: "belt-hex", name: "Oboustranný klínový řemen (šestihranný)", group: "Řemeny a řemenice", icon: "settings", supply: "standard",
  standards: ["DIN 7722", "ISO 5289"], keywords: ["oboustranny klinovy remen", "sestihranny remen", "double v-belt", "hexagonal belt", "doppelkeilriemen", "aa", "bb", "cc"],
  params: [profileParam(V_HEX, "AA"), { ...lenParam(1524), hint: tr("délka v ose řemene; označení je v palcích (AA 60 = 1524 mm)") } as ParamSchema, ...wheelParams("d"), openParam],
  sizes: { key: "profile", columns: [{ key: "profile", label: tr("Profil") }, { key: "b", label: tr("Šířka b") }, { key: "h", label: tr("Výška h") }, { key: "codes", label: tr("Délky v palcích") }], rows: Object.entries(V_HEX).map(([profile, p]) => ({ profile, b: p.b, h: p.h, codes: p.codes })) },
  parse: (q) => {
    const m = noWheels(q).match(/(?:^|[^a-z\d])h?(aa|bb|cc|dd)(?:\s?(\d{2,5}))?(?![a-z\d])/);
    if (!isBelt(q) || otherKind(q, "v", "hex") || !(m || /oboustrann|sestihran|hexagon|double|doppel/.test(q))) return null;
    const n = Number(m?.[2] ?? 0);
    return { values: { ...wheels(q, "d"), ...(isOpen(q) ? { open: true } : {}), ...(m ? { profile: m[1].toUpperCase() } : {}), ...(n ? { L: n < 400 ? Math.round(n * 254) / 10 : n } : {}) }, score: m ? (n ? 1 : 0.85) : 0.7 };
  },
  describe: (v) => describeBelt(() => hexSpec(v), `${fmt(V_HEX[str(v.profile)].b)}×${fmt(V_HEX[str(v.profile)].h)}`),
  make: (v) => beltDoc(hexSpec(v)),
};

/** základní profil násobného řemene (klasický nebo úzký) */
const baseOf = (k: string): VProfile => V_NARROW[V_BANDED[k].base] ?? V_CLASSIC[V_BANDED[k].base];
const bandedTab: Record<string, VProfile> = Object.fromEntries(Object.entries(V_BANDED).map(([k, x]) => [k, { ...baseOf(k), alt: x.alt }]));
const ribs = (v: Values) => Math.min(5, Math.max(2, Math.round(num(v.n, 3))));
const bandedSpec = (v: Values): BeltSpec => {
  const k = str(v.profile, "SPB");
  const g = V_BANDED[k];
  const s = spec(v, bandedTab, "Násobný klínový řemen {0}");
  const p = baseOf(k);
  // hřbet leží nad okraji drážek řemenice (ty jsou u SPZ 2,2 a SPA 2,8 mm nad výpočtovou čarou)
  const to = Math.max(topOffset(p.b, p.bd, p.dl), k === "SPZ" ? 2.25 : 0) + (p.bd ? 0.02 : 0);
  const number = `${ribs(v)}×${s.number}`;
  return { ...s, name: tr("Násobný klínový řemen {0}", number), number, section: bandedSection(p.b, p.h, p.u, g.e, g.H, ribs(v), to) };
};
export const bandedBelt: Family = {
  id: "belt-banded", name: "Násobný klínový řemen se společným hřbetem", group: "Řemeny a řemenice", icon: "settings", supply: "standard",
  standards: ["ISO 5291", "DIN 7753-1", "DIN 2215"], keywords: ["nasobny klinovy remen", "spolecny hrbet", "kraftband", "banded v-belt", "joined v-belt", "verbundkeilriemen"],
  params: [profileParam(bandedTab, "SPB"), { key: "n", label: tr("Počet klínů"), kind: "number", min: 2, max: 5, step: 1, unit: "", default: 3 }, lenParam(2000), lkParam, ...wheelParams("d"), openParam],
  sizes: { key: "profile", columns: [{ key: "profile", label: tr("Profil") }, { key: "e", label: tr("Rozteč klínů e") }, { key: "b", label: tr("Šířka b") }, { key: "H", label: tr("Celková výška H") }], rows: Object.entries(V_BANDED).map(([profile, x]) => ({ profile, e: x.e, b: baseOf(profile).b, H: x.H })) },
  parse: (q) => {
    const word = /nasobn|spolecn|kraftband|banded|joined|verbund/.test(q);
    const m = q.match(/(?:^|\s)([2-5])\s?(?:x\s?|\/\s?|klin\S*\s|ribs?\s)?\s?r?(?=(?:sp[zabc]|[358]v|9j|15j|25j|h[abcd])(?![a-z]))/);
    if (!isBelt(q) || otherKind(q, "v", "banded") || !(word || m)) return null;
    const rest = (m ? q.replace(m[0], " ") : q).replace(/(?:^|\s)r(?=sp[zabc]|[358]v)/, " ");
    const r = parseV(bandedTab, rest);
    const n = m?.[1] ?? (q.match(/([2-5])\s?(?:klin|ribs?|rillen)/) ?? [])[1];
    return { values: { ...r.values, ...(n ? { n: Number(n) } : {}) }, score: Math.min(1, 0.65 + 0.2 * r.hits) };
  },
  describe: (v) => describeBelt(() => bandedSpec(v), `e ${fmt(V_BANDED[str(v.profile)].e)}, H ${fmt(V_BANDED[str(v.profile)].H)}`, offSeries(bandedTab[str(v.profile)], v)),
  make: (v) => beltDoc(bandedSpec(v)),
};

export const V_BELTS: Family[] = [classicBelt, narrowBelt, coggedBelt, hexBelt, bandedBelt, linkBelt];
