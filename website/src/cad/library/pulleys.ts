/**
 * Řemenice k ostatním řemenům: ozubené (T, AT, palcové, S, R, 2 mm – prvek `gear.pulley`), Poly-V, ploché a pro kruhový řemen.
 * Ozubená HTD a klínová zůstávají v gears.ts.
 */
import { BELT_NAMES, beltInfo, beltTitle, HTD } from "../gears/tables";
import { tr } from "../i18n";
import type { Feature, Vec2 } from "../types";
import { uid } from "../types";
import { arc, line, round } from "./belt-path";
import { isBelt, KIND } from "./belt-parse";
import { TIMING } from "./belt-timing-tables";
import { CROWN, POLYV, ROUND_SIZES } from "./belt-tables";
import { autoBore, boreFeatures, boreParams } from "./gears";
import { nums, tagged } from "./parse-util";
import type { Family, Values } from "./types";
import { fmt, num, part, revolveProfile, sketch, str, XZ } from "./util";

const TAN20 = Math.tan(Math.PI / 9);
const isPulley = (q: string) => !isBelt(q) && /remenic|pulley|scheibe/.test(q);
const body = (v: Values, d: number, width: number): Feature[] => boreFeatures(v.bore === undefined ? autoBore(d) : num(v.bore), v.keyway !== false, num(v.hub), num(v.hubL), width);
const COLOR = "#7f8a96";

const OTHER = BELT_NAMES.filter((k) => !HTD[k]);
export const timingPulley: Family = {
  id: "tpulley", name: "Ozubená řemenice T, AT, palcová, S, R a 2 mm", group: "Řemeny a řemenice", icon: "settings",
  standards: ["DIN 7721", "ISO 5294", "ISO 13050"], keywords: ["ozubena remenice", "timing pulley", "zahnriemenscheibe", "t5", "t10", "at5", "at10", "xl", "s8m", "r8m", "gt2"],
  params: [
    { key: "profile", label: tr("Profil"), kind: "enum", options: OTHER.map((k) => ({ v: k, l: `${beltTitle(k)} – ${tr("rozteč {0}", fmt(beltInfo(k)!.p))}` })), default: "T5" },
    { key: "z", label: tr("Počet zubů z"), kind: "number", min: 10, max: 216, step: 1, unit: "", default: 20 },
    { key: "w", label: tr("Šířka řemene"), kind: "number", min: 2, max: 500, step: 1, unit: "mm", default: 10 },
    { key: "flanges", label: tr("Bočnice"), kind: "bool", default: true },
    ...boreParams,
  ],
  sizes: { key: "profile", columns: [{ key: "profile", label: tr("Profil") }, { key: "p", label: tr("Rozteč") }, { key: "u2", label: "d₀ − dₐ" }], rows: OTHER.map((k) => ({ profile: k, p: beltInfo(k)!.p, u2: fmt(beltInfo(k)!.u2) })) },
  parse: (q) => {
    if (!isPulley(q)) return null;
    const k = /gt2/.test(q) ? "2M" : [...OTHER].sort((a, b) => b.length - a.length).find((x) => x.length > 1 && new RegExp(`(?:^|[^a-z\\d.])${x.toLowerCase().replace(".", "\\.")}(?![a-z\\d.])`).test(q)) ?? (/remenic|pulley|scheibe/.test(q) ? /(?:^|\s)([lh])(?=\s\D|$)/.exec(q)?.[1].toUpperCase() : undefined);
    if (!k) return /ozuben|timing|zahn/.test(q) && !/(?:^|\s)\d+m(?:\s|$)|htd/.test(q) ? { values: {}, score: 0.5 } : null;
    const rest = nums(q.replace("gt2", " ").replace(k.toLowerCase(), " "));
    const z = tagged(q, "z") ?? rest.find((n) => n >= 10 && n <= 216 && Number.isInteger(n));
    const w = (q.match(/(?:sirk\S*|width|breite)\s?=?\s?(\d+(?:\.\d+)?)/) ?? [])[1];
    return { values: { profile: k, ...(z ? { z } : {}), w: w ? Number(w) : TIMING[k].w[Math.min(1, TIMING[k].w.length - 1)] }, score: z ? 1 : 0.9 };
  },
  describe: (v) => tr("Řemenice {0} – {1} zubů – šířka {2}", beltTitle(str(v.profile)), num(v.z), fmt(num(v.w))),
  make: (v) => {
    const k = str(v.profile, "T5");
    const z = Math.max(10, Math.round(num(v.z, 20)));
    const d0 = (z * beltInfo(k)!.p) / Math.PI;
    const bore = v.bore === undefined ? autoBore(d0) : num(v.bore);
    const data = { profile: k, z, w: num(v.w, 10), flanges: v.flanges !== false, bore, keyway: bore >= 6 && v.keyway !== false, hubD: num(v.hub), hubL: num(v.hubL), mode: "new" };
    return part(tr("Řemenice {0} z{1}", beltTitle(k), z), "hlinik", [{ id: uid(), name: tr("Řemenice {0} z{1}", beltTitle(k), z), type: "ext", ext: "gear.pulley", data }], `${beltTitle(k)}-${z}-${fmt(num(v.w))}`, "#d6d9dd");
  },
  simple: "tvar drážky ozubené řemenice je přiblížený, rozteč a průměry jsou přesné",
};

export const polyPulley: Family = {
  id: "polypulley", name: "Řemenice Poly-V", group: "Řemeny a řemenice", icon: "settings",
  standards: ["ISO 9982", "DIN 7867"], keywords: ["remenice poly-v", "drazkova remenice", "poly-v pulley", "ribbed pulley", "pj", "pk", "pl"],
  params: [{ key: "profile", label: tr("Profil"), kind: "enum", options: Object.entries(POLYV).map(([k, p]) => ({ v: k, l: `${k} – ${tr("rozteč {0}", fmt(p.e))}` })), default: "PK" }, { key: "de", label: tr("Účinný (vnější) průměr de"), kind: "number", min: 13, max: 2000, step: 1, unit: "mm", default: 100 }, { key: "n", label: tr("Počet drážek"), kind: "number", min: 1, max: 60, step: 1, unit: "", default: 6 }, ...boreParams],
  parse: (q) => {
    if (!isPulley(q) || !KIND.poly.test(q)) return null;
    const m = q.match(/(?:^|[^a-z\d])(?:(\d{1,2})\s?)?(p[hjklm])(?![a-z])/);
    const n = m?.[1] ?? (q.match(/(\d{1,2})\s?(?:draz|zeb|rib|groov|rillen)/) ?? [])[1];
    const de = tagged(q, "de") ?? tagged(q, "d") ?? nums(q.replace(m?.[0] ?? " ", " ")).find((x) => x >= 13 && String(x) !== n);
    return { values: { ...(m ? { profile: m[2].toUpperCase() } : {}), ...(n ? { n: Number(n) } : {}), ...(de ? { de } : {}) }, score: m ? 1 : 0.75 };
  },
  describe: (v) => tr("Řemenice Poly-V {0}{1} – de {2}", num(v.n), str(v.profile), fmt(num(v.de))),
  make: (v) => {
    const k = str(v.profile, "PK");
    const p = POLYV[k];
    const n = Math.max(1, Math.round(num(v.n, 6)));
    const R = num(v.de, 100) / 2;
    const flat = p.rt * (1 / Math.sin(Math.PI / 9) - 1) * TAN20; // ploška místo zaoblení vrcholu (stejná jako u řemene)
    const depth = Math.min(p.hr + 0.1 * p.e, (p.e / 2 - flat) / TAN20 - 0.05 * p.e);
    const low = p.e / 2 - flat - depth * TAN20;
    const width = 2 * p.f + (n - 1) * p.e;
    const prof: Vec2[] = [[0, 0], [R, 0]];
    for (let i = 0; i < n; i++) {
      const z = p.f + i * p.e;
      // krajní drážka nesmí přesáhnout okraj (f může být menší než polovina rozteče)
      prof.push([R, z - p.e / 2 + flat], [R - depth, z - low], [R - depth, z + low], [R, z + p.e / 2 - flat]);
    }
    prof.push([R, width], [0, width]);
    return part(tr("Řemenice Poly-V {0}{1} de{2}", n, k, fmt(2 * R)), "ocel", [...revolveProfile(tr("Řemenice"), prof, "new"), ...body(v, 2 * R, width)], tr("Řemenice {0} {1}×{2}", k, fmt(2 * R), n), COLOR);
  },
  simple: "vrcholy a dna drážek řemenice jsou rovné plošky místo zaoblení",
};

const crownH = (d: number) => (CROWN.find(([to]) => d <= to) ?? CROWN[CROWN.length - 1])[1];
export const flatPulley: Family = {
  id: "flatpulley", name: "Řemenice pro plochý řemen", group: "Řemeny a řemenice", icon: "settings",
  standards: ["ISO 22"], keywords: ["plocha remenice", "remenice pro plochy remen", "vypoukla remenice", "flat pulley", "crowned pulley", "flachriemenscheibe"],
  params: [{ key: "d", label: tr("Průměr řemenice"), kind: "number", min: 20, max: 2000, step: 1, unit: "mm", default: 125 }, { key: "B", label: tr("Šířka věnce"), kind: "number", min: 5, max: 1000, step: 1, unit: "mm", default: 60 }, { key: "crown", label: tr("Vypouklý věnec (ISO 22)"), kind: "bool", default: true, hint: tr("drží řemen uprostřed; v převodu stačí větší řemenice") }, ...boreParams],
  sizes: { key: "d", columns: [{ key: "d", label: tr("Průměr do") }, { key: "h", label: tr("Vypouklost h") }], rows: CROWN.map(([d, h]) => ({ d, h })) },
  parse: (q) => {
    if (!isPulley(q) || !/ploch|vypoukl|flat|flach|crown/.test(q)) return null;
    const n = nums(q);
    const d = tagged(q, "d") ?? n[0];
    const B = tagged(q, "b") ?? n[1];
    return { values: { ...(d ? { d } : {}), ...(B ? { B } : {}), ...(/rovn|valcov|cylindr/.test(q) ? { crown: false } : {}) }, score: d ? 1 : 0.9 };
  },
  describe: (v) => tr("Řemenice pro plochý řemen Ø{0}×{1}", fmt(num(v.d)), fmt(num(v.B))) + (v.crown !== false ? ` – ${tr("vypouklá {0}", fmt(crownH(num(v.d))))}` : ""),
  make: (v) => {
    const [R, B] = [num(v.d, 125) / 2, num(v.B, 60)];
    const h = v.crown !== false ? crownH(2 * R) : 0;
    // jmenovitý průměr je uprostřed věnce, okraje jsou o h níž
    const [a, b]: Vec2[] = [[R - h, 0], [R - h, B]];
    const sk = sketch(tr("{0} – profil", tr("Řemenice")), XZ(0), [line([0, 0], a), h ? arc(a, round([R, B / 2]), b) : line(a, b), line(b, [0, B]), line([0, B], [0, 0])]);
    return part(tr("Řemenice pro plochý řemen Ø{0}×{1}", fmt(2 * R), fmt(B)), "ocel", [sk, { id: uid(), name: tr("Řemenice"), type: "revolve", sketchId: sk.id, angle: 360, axis: "y", mode: "new" }, ...body(v, 2 * R, B)], `ISO 22 ${fmt(2 * R)}×${fmt(B)}`, COLOR);
  },
};

export const roundPulley: Family = {
  id: "roundpulley", name: "Řemenice pro kruhový řemen", group: "Řemeny a řemenice", icon: "settings",
  standards: ["katalogová řada"], keywords: ["remenice pro kruhovy remen", "round belt pulley", "rundriemenscheibe"],
  params: [{ key: "d", label: tr("Průměr řemene"), kind: "number", min: 1, max: 50, step: 0.5, unit: "mm", default: 6 }, { key: "dp", label: tr("Průměr v ose řemene"), kind: "number", min: 10, max: 2000, step: 1, unit: "mm", default: 80 }, ...boreParams],
  sizes: { key: "d", columns: [{ key: "d", label: tr("Průměr řemene") }, { key: "dmin", label: tr("Nejmenší řemenice") }], rows: Object.entries(ROUND_SIZES).map(([d, dmin]) => ({ d: Number(d), dmin })).sort((a, b) => a.d - b.d) },
  parse: (q) => {
    if (!isPulley(q) || !/kruhov|kulat|round|rund/.test(q)) return null;
    const n = nums(q);
    return { values: { ...(n.find((x) => x <= 20) ? { d: n.find((x) => x <= 20)! } : {}), ...(n.find((x) => x > 20) ? { dp: n.find((x) => x > 20)! } : {}) }, score: 0.95 };
  },
  describe: (v) => tr("Řemenice pro kruhový řemen Ø{0} – průměr {1}", fmt(num(v.d)), fmt(num(v.dp))),
  make: (v) => {
    const [d, dp] = [num(v.d, 6), num(v.dp, 80)];
    if (dp <= 1.5 * d) throw new Error(tr("Průměr řemenice je na řemen Ø{0} malý.", fmt(d)));
    const r = 0.525 * d; // drážka o 5 % větší než řemen, hloubka do poloviny řemene
    const [R, B] = [dp / 2, 2 * d];
    const c = R - d / 2 + r;
    const half = Math.sqrt(r * r - (c - R) ** 2);
    const [a, b]: Vec2[] = [round([R, B / 2 - half]), round([R, B / 2 + half])];
    const sk = sketch(tr("{0} – profil", tr("Řemenice")), XZ(0), [line([0, 0], [R, 0]), line([R, 0], a), arc(a, round([R - d / 2, B / 2]), b), line(b, [R, B]), line([R, B], [0, B]), line([0, B], [0, 0])]);
    return part(tr("Řemenice pro kruhový řemen Ø{0} – průměr {1}", fmt(d), fmt(dp)), "ocel", [sk, { id: uid(), name: tr("Řemenice"), type: "revolve", sketchId: sk.id, angle: 360, axis: "y", mode: "new" }, ...body(v, dp, B)], tr("Řemenice pro kruhový řemen {0}×{1}", fmt(d), fmt(dp)), COLOR);
  },
  simple: "tvar drážky řemenice pro kruhový řemen je přiblížený",
};

export const PULLEYS: Family[] = [timingPulley, polyPulley, flatPulley, roundPulley];
