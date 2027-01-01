/** Řemeny: široké variátorové (ISO 1604), drážkové Poly-V (ISO 9982), ploché a kruhové / čtvercové. Dráha a těleso viz belt-shape.ts. */
import { tr } from "../i18n";
import { isBelt, isOpen, noWheels, openParam, otherKind, wheelParams, wheels } from "./belt-parse";
import { beltDoc, polySection, vSection, wheelD, type BeltSpec } from "./belt-shape";
import { inSeries, POLYV, ROUND_SIZES, V_VARIO } from "./belt-tables";
import { describeBelt } from "./belts";
import { dims } from "./parse-util";
import type { Family, ParamSchema, Values } from "./types";
import { bool, fmt, num, str } from "./util";

const lenParam = (d: number, hint: string): ParamSchema => ({ key: "L", label: tr("Délka řemene"), kind: "number", min: 50, max: 20000, step: 1, unit: "mm", default: d, hint });
const openTail = (v: Values) => (bool(v.open) ? ` ${tr("otevřený")}` : "");
const off = (lens: string | undefined, L: number) => (inSeries(lens, L) === false ? ` – ${tr("délka mimo běžnou řadu")}` : "");

const varioSpec = (v: Values): BeltSpec => {
  const k = str(v.profile, "W25");
  const p = V_VARIO[k];
  const L = num(v.L);
  const u = p.b - 2 * p.h * Math.tan((p.a / 2) * (Math.PI / 180));
  const code = `${k}×${fmt(L)}`;
  return { name: tr("Variátorový řemen {0}", code), number: code + openTail(v), section: vSection(p.b, p.h, u, p.h / 4), L, d1: wheelD(v, 1, L, p.dmin), d2: wheelD(v, 2, L, p.dmin), open: bool(v.open), gap: p.h / 2 };
};
export const varioBelt: Family = {
  id: "belt-vario", name: "Variátorový klínový řemen široký", group: "Řemeny a řemenice", icon: "settings", supply: "standard",
  standards: ["ISO 1604", "DIN 7719"], keywords: ["variatorovy remen", "siroky klinovy remen", "variable speed belt", "breitkeilriemen"],
  params: [{ key: "profile", label: tr("Profil"), kind: "enum", options: Object.entries(V_VARIO).map(([k, p]) => ({ v: k, l: `${k} – ${fmt(p.b)}×${fmt(p.h)}` })), default: "W25" }, lenParam(1000, tr("výpočtová délka Lw")), ...wheelParams("d"), openParam],
  sizes: { key: "profile", columns: [{ key: "profile", label: tr("Profil") }, { key: "w", label: tr("Výpočtová šířka w") }, { key: "b", label: tr("Šířka b") }, { key: "h", label: tr("Výška h") }, { key: "a", label: tr("Úhel boků") }], rows: Object.entries(V_VARIO).map(([profile, p]) => ({ profile, w: p.w, b: p.b, h: p.h, a: p.a })) },
  parse: (q) => {
    const m = noWheels(q).match(/(?:^|[^a-z\d.])w\s?(16|20|25|31\.5|40|50|63|80)(?:\s?[x-]?\s?(\d{3,5}))?(?![\d.])/);
    if (!isBelt(q) || otherKind(q, "v", "vario") || !(m || /variator|sirok|variable|breitkeil/.test(q))) return null;
    return { values: { ...wheels(q, "d"), ...(isOpen(q) ? { open: true } : {}), ...(m ? { profile: `W${m[1]}` } : {}), ...(m?.[2] ? { L: Number(m[2]) } : {}) }, score: m ? (m[2] ? 1 : 0.85) : 0.7 };
  },
  describe: (v) => describeBelt(() => varioSpec(v), `${fmt(V_VARIO[str(v.profile)].b)}×${fmt(V_VARIO[str(v.profile)].h)}`, off(V_VARIO[str(v.profile)].lens, num(v.L))),
  make: (v) => beltDoc(varioSpec(v)),
  simple: "spodní strana řemene je hladká, skutečný řemen mívá vroubky",
};

const polySpec = (v: Values): BeltSpec => {
  const k = str(v.profile, "PK");
  const n = Math.min(60, Math.max(1, Math.round(num(v.n, 6))));
  const L = num(v.L);
  const code = `${n}${k} ${fmt(L)}`;
  return { name: tr("Drážkový řemen {0}", code), number: code + openTail(v), section: polySection(POLYV[k], n), L, d1: wheelD(v, 1, L, POLYV[k].dmin), d2: wheelD(v, 2, L, POLYV[k].dmin), open: bool(v.open) };
};
export const polyBelt: Family = {
  id: "belt-polyv", name: "Drážkový řemen Poly-V", group: "Řemeny a řemenice", icon: "settings", supply: "standard",
  standards: ["ISO 9982", "DIN 7867"], keywords: ["drazkovy remen", "zebrovy remen", "poly-v", "ribbed belt", "multi-rib belt", "keilrippenriemen", "ph", "pj", "pk", "pl", "pm"],
  params: [{ key: "profile", label: tr("Profil"), kind: "enum", options: Object.entries(POLYV).map(([k, p]) => ({ v: k, l: `${k} – ${tr("rozteč {0}", fmt(p.e))}` })), default: "PK" }, { key: "n", label: tr("Počet žeber"), kind: "number", min: 1, max: 60, step: 1, unit: "", default: 6 }, lenParam(1195, tr("účinná délka Le na vnějším průměru řemenic")), ...wheelParams("d"), openParam],
  sizes: { key: "profile", columns: [{ key: "profile", label: tr("Profil") }, { key: "e", label: tr("Rozteč žeber e") }, { key: "H", label: tr("Celková výška H") }, { key: "hr", label: tr("Výška žebra") }, { key: "dmin", label: tr("Nejmenší řemenice") }], rows: Object.entries(POLYV).map(([profile, p]) => ({ profile, e: p.e, H: p.H, hr: p.hr, dmin: p.dmin })) },
  parse: (q0) => {
    const q = noWheels(q0);
    if (!isBelt(q0) || otherKind(q0, "poly", "v")) return null;
    const m = q.match(/(?:^|[^a-z\d])(?:(\d{1,2})\s?)?(p[hjklm])(?:[\s-]?(\d{3,5}))?(?![a-z\d])/);
    if (!m && !/drazkov|zebrov|poly[\s-]?v|ribbed|rippen|multi-?rib/.test(q)) return null;
    const n = m?.[1] ?? (q.match(/(\d{1,2})\s?(?:zeb|draz(?!kov)|ribs?|rippen(?!r))/) ?? [])[1];
    return { values: { ...wheels(q0, "d"), ...(isOpen(q0) ? { open: true } : {}), ...(m ? { profile: m[2].toUpperCase() } : {}), ...(n ? { n: Number(n) } : {}), ...(m?.[3] ? { L: Number(m[3]) } : {}) }, score: m ? (m[3] ? 1 : 0.85) : 0.7 };
  },
  describe: (v) => describeBelt(() => polySpec(v), tr("šířka {0}", fmt(num(v.n, 6) * POLYV[str(v.profile)].e)), off(POLYV[str(v.profile)].lens, num(v.L))),
  make: (v) => beltDoc(polySpec(v)),
  simple: "žebra řemene mají rovné boky 40° bez zaoblení",
};

const flatSpec = (v: Values): BeltSpec => {
  const [b, t, L] = [num(v.b, 50), num(v.t, 3), num(v.L, 1500)];
  if (!(b > 0 && t > 0)) throw new Error(tr("Šířka a tloušťka řemene musí být kladné."));
  const code = `${fmt(b)}×${fmt(t)}×${fmt(L)}`;
  return { name: tr("Plochý řemen {0}", code), number: `${tr("Plochý řemen {0}", code)}${openTail(v)}`, section: [[0, -b / 2], [t, -b / 2], [t, b / 2], [0, b / 2]], L, d1: wheelD(v, 1, L, 40 * t), d2: wheelD(v, 2, L, 40 * t), open: bool(v.open), gap: 1 };
};
export const flatBelt: Family = {
  id: "belt-flat", name: "Plochý řemen", group: "Řemeny a řemenice", icon: "settings", supply: "buy",
  standards: ["ISO 22"], keywords: ["plochy remen", "flat belt", "flachriemen"],
  params: [{ key: "b", label: tr("Šířka b"), kind: "number", min: 3, max: 1000, step: 1, unit: "mm", default: 50 }, { key: "t", label: tr("Tloušťka t"), kind: "number", min: 0.3, max: 20, step: 0.1, unit: "mm", default: 3 }, lenParam(1500, tr("vnitřní délka Li")), ...wheelParams("d"), openParam],
  parse: (q) => {
    const word = /ploch|flat|flachriemen/.test(q);
    if (!isBelt(q) || !word || otherKind(q, "flat")) return null;
    const d = dims(noWheels(q));
    const L = d[2] ?? Number((noWheels(q).match(/(?:^|[^a-z])(?:l|li|delka|length|lange)\s?=?\s?(\d+(?:\.\d+)?)/) ?? [])[1]);
    return { values: { ...wheels(q, "d"), ...(isOpen(q) ? { open: true } : {}), ...(d.length > 1 ? { b: d[0], t: d[1] } : {}), ...(L ? { L } : {}) }, score: d.length > 1 ? 1 : 0.75 };
  },
  describe: (v) => describeBelt(() => flatSpec(v), `b ${fmt(num(v.b))}, t ${fmt(num(v.t))}`),
  make: (v) => beltDoc(flatSpec(v)),
};

const roundSpec = (v: Values): BeltSpec => {
  const sq = v.shape === "square";
  const d = num(v.d, 6);
  const L = num(v.L, 1000);
  if (!(d > 0)) throw new Error(tr("Šířka a tloušťka řemene musí být kladné."));
  const dmin = ROUND_SIZES[String(d)] ?? 14 * d;
  const name = sq ? tr("Čtvercový řemen {0}×{0}×{1}", fmt(d), fmt(L)) : tr("Kruhový řemen Ø{0}×{1}", fmt(d), fmt(L));
  return { name, number: name + openTail(v), section: sq ? [[-d / 2, -d / 2], [d / 2, -d / 2], [d / 2, d / 2], [-d / 2, d / 2]] : { r: d / 2, u: 0 }, L, d1: wheelD(v, 1, L, dmin), d2: wheelD(v, 2, L, dmin), open: bool(v.open), gap: d };
};
export const roundBelt: Family = {
  id: "belt-round", name: "Kruhový řemen", group: "Řemeny a řemenice", icon: "settings", supply: "buy",
  standards: ["katalogová řada"], keywords: ["kruhovy remen", "kulaty remen", "ctvercovy remen", "round belt", "rundriemen", "square belt"],
  params: [{ key: "shape", label: tr("Průřez"), kind: "enum", options: [{ v: "round", l: tr("kruhový") }, { v: "square", l: tr("čtvercový") }], default: "round" }, { key: "d", label: tr("Průměr / strana"), kind: "number", min: 1, max: 50, step: 0.5, unit: "mm", default: 6 }, lenParam(1000, tr("délka v ose řemene")), ...wheelParams("d"), openParam],
  sizes: { key: "d", columns: [{ key: "d", label: tr("Průměr / strana") }, { key: "dmin", label: tr("Nejmenší řemenice") }], rows: Object.entries(ROUND_SIZES).map(([d, dmin]) => ({ d: Number(d), dmin })).sort((a, b) => a.d - b.d) },
  parse: (q) => {
    if (!isBelt(q) || !/kruhov|kulat|round|rundriemen|ctvercov|square|vierkant/.test(q) || otherKind(q, "round")) return null;
    const square = /ctvercov|square|vierkant/.test(q);
    const d = dims(noWheels(q));
    if (square && d.length > 1 && d[0] === d[1]) d.splice(1, 1);
    const one = (noWheels(q).match(/(?:^|[^\d.])(\d{1,2}(?:\.\d)?)(?![\d.])/) ?? [])[1];
    return { values: { ...wheels(q, "d"), ...(isOpen(q) ? { open: true } : {}), ...(square ? { shape: "square" } : {}), ...(d.length ? { d: d[0], ...(d[1] ? { L: d[1] } : {}) } : one ? { d: Number(one) } : {}) }, score: d.length ? 1 : 0.8 };
  },
  describe: (v) => { const s = roundSpec(v); return describeBelt(() => s, v.shape === "square" ? `a ${fmt(num(v.d))}` : `Ø${fmt(num(v.d))}`); },
  make: (v) => beltDoc(roundSpec(v)),
};

export const BELTS2: Family[] = [varioBelt, polyBelt, flatBelt, roundBelt];
