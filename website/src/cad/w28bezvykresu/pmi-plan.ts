/**
 * Co z údajů u ploch půjde do STEP strojově čitelně (BD28-06). Plán je jediný zdroj pro zápis (pmi-step.ts) i pro kontrolu
 * zpětným čtením (pmi-read.ts): každý údaj má jednoznačný klíč, který čtečka složí znovu jen z entit souboru.
 * Co sémantický tvar podle ISO 10303-242 nemá (nebo mu něco chybí, např. základna), jde na plochu jako text – a řekne se to.
 */
import type { FaceLite } from "../agent";
import { parseZone } from "../drawing-fits";
import { parseTolArg } from "../drawing-tolrules";
import type { CadDoc, FunctionalMark, GdtSymbol } from "../types";
import { quiet } from "../w28hlaseni/quiet";
import { planeDatum } from "./check";
import { factsOf, sameCylinder } from "./spec";

export type PmiRange = { fit: { letter: string; grade: string; hole: boolean } } | { lower: number; upper: number };
/** základna v rámečku: jedno písmeno, nebo společná A-B; `m` = maximum / minimum materiálu */
export type PmiDatumRef = { l: string; m?: "M" | "L" }[];
export type PmiItem =
  | { t: "size"; nominal: number; range: PmiRange }
  | { t: "dist"; from: number[]; nominal: number; range: PmiRange }
  | { t: "gtol"; sym: GdtSymbol; value: number; dia?: true; mod?: "M" | "L" | "CZ"; datums: PmiDatumRef[] }
  | { t: "datum"; label: string }
  | { t: "ra"; param: string; value: number }
  | { t: "text"; name: string; value: string };
export type PmiGroup = { faces: number[]; items: PmiItem[] };
export type PmiPlan = { groups: PmiGroup[]; /** texty pro celý díl (obecná tolerance, technické podmínky) */ part: Extract<PmiItem, { t: "text" }>[]; /** údaje, které nemají plochu – do souboru se nedostanou */ lost: FunctionalMark[] };

/** entita AP242 pro charakteristiku; `datum` = bez základny ji norma nezná */
export const GTOL_ENTITY: Record<GdtSymbol, { e: string; name: string; datum?: true; form?: true }> = {
  straight: { e: "STRAIGHTNESS_TOLERANCE", name: "straightness", form: true }, flat: { e: "FLATNESS_TOLERANCE", name: "flatness", form: true }, circ: { e: "ROUNDNESS_TOLERANCE", name: "roundness", form: true }, cyl: { e: "CYLINDRICITY_TOLERANCE", name: "cylindricity", form: true },
  prof: { e: "SURFACE_PROFILE_TOLERANCE", name: "surface profile" }, line: { e: "LINE_PROFILE_TOLERANCE", name: "line profile" }, pos: { e: "POSITION_TOLERANCE", name: "position" },
  par: { e: "PARALLELISM_TOLERANCE", name: "parallelism", datum: true }, perp: { e: "PERPENDICULARITY_TOLERANCE", name: "perpendicularity", datum: true }, angle: { e: "ANGULARITY_TOLERANCE", name: "angularity", datum: true },
  conc: { e: "COAXIALITY_TOLERANCE", name: "coaxiality", datum: true }, sym: { e: "SYMMETRY_TOLERANCE", name: "symmetry", datum: true }, runout: { e: "CIRCULAR_RUNOUT_TOLERANCE", name: "circular runout", datum: true }, truns: { e: "TOTAL_RUNOUT_TOLERANCE", name: "total runout", datum: true },
};

const r6 = (n: number) => Math.round(n * 1e6) / 1e6 || 0;
const dec = (s: string) => Number(s.replace(",", "."));
const RING: Record<string, "M" | "L"> = { "Ⓜ": "M", "Ⓛ": "L" };

/** nese díl údaje, které do STEP patří? Jinak zůstane soubor bajt po bajtu stejný. */
export const carriesPmi = (doc: CadDoc): boolean => doc.kind !== "assembly" && doc.kind !== "draft" && !!(doc.functional?.length || doc.mbd?.on || doc.mbd?.general);

function rangeOf(text: string, nominal: number): PmiRange | null {
  const z = parseZone(text);
  if (z) return { fit: { letter: z.letter, grade: String(z.grade), hole: z.hole } };
  let t;
  try {
    t = parseTolArg(text, nominal).tol;
  } catch (e) {
    return quiet(e, "mbd.pmi-range", null); // zápis, který není úchylka, jde jako text
  }
  if (!t) return null;
  if (t.kind === "sym") return { lower: r6(-t.v), upper: r6(t.v) };
  if (t.kind === "dev") return { lower: r6(t.lower), upper: r6(t.upper) };
  if (t.kind === "limits") return { lower: r6(t.min - nominal), upper: r6(t.max - nominal) };
  return null;
}
function datumsOf(s: string | undefined): PmiDatumRef[] | null {
  if (!s) return [];
  const out: PmiDatumRef[] = [];
  for (const cell of s.split("|")) {
    const l = cell.split("-").map((x) => /^([A-Z])([ⓂⓁ])?$/.exec(x.trim()));
    if (!l.every(Boolean)) return null;
    out.push(l.map((m) => ({ l: m![1], ...(m![2] ? { m: RING[m![2]] } : {}) })));
  }
  return out;
}

export function pmiPlan(doc: CadDoc, faces: readonly FaceLite[]): PmiPlan {
  const { facts, lost } = factsOf(doc, faces);
  const byIndex = new Map(faces.map((f) => [f.index, f]));
  const groups: PmiGroup[] = [];
  const seen = new Set<number>();
  const labels = new Map<string, number>();
  for (const [i, f] of [...facts].sort((a, b) => a[0] - b[0])) for (const d of f.datum) if (!labels.has(d)) labels.set(d, i);
  for (const [i, f] of [...facts].sort((a, b) => a[0] - b[0])) {
    if (seen.has(i)) continue;
    const l = sameCylinder(faces, i).filter((k) => facts.has(k)).sort((a, b) => a - b);
    l.forEach((k) => seen.add(k));
    const face = byIndex.get(i);
    const items: PmiItem[] = [];
    const text = (name: string, value: string) => items.push({ t: "text", name, value });
    f.datum.forEach((d, k) => (k === 0 && labels.get(d) === i ? items.push({ t: "datum", label: d }) : text("datum", d)));
    const c = face?.cyl && !face.cyl.cone ? face.cyl : null;
    for (const t of new Set(f.tol.map((x) => x.text))) {
      const from = c ? null : planeDatum(faces, facts, i);
      const nominal = c ? r6(2 * c.r) : (from?.dist ?? 0);
      const range = nominal && !items.some((x) => x.t === "size" || x.t === "dist") ? rangeOf(t, nominal) : null;
      if (range && c && !("fit" in range && range.fit.hole !== !!c.inner)) items.push({ t: "size", nominal, range });
      else if (range && from && !("fit" in range)) items.push({ t: "dist", from: [from.face], nominal, range });
      else text("tolerance", t);
    }
    for (const g of f.gtol) {
      const m = /^(Ø)?\s*(\d+(?:[.,]\d+)?)\s*(Ⓜ|Ⓛ|CZ)?$/.exec(g.value);
      const ds = datumsOf(g.datum);
      const e = GTOL_ENTITY[g.symbol];
      const all = `${e.name} ${g.value}${g.datum ? ` ${g.datum.replace(/\|/g, " ")}` : ""}`;
      const refs = (ds ?? []).flat();
      const own = refs.some((d) => f.datum.includes(d.l));
      const ok = m && ds && refs.every((d) => labels.has(d.l)) && !own && (ds.length || !e.datum);
      // tolerance tvaru (rovinnost, válcovitost …) se podle ISO 1101 k základně nevztahuje: zapíše se bez ní a plné znění jde jako text
      if (ok || (m && e.form)) items.push({ t: "gtol", sym: g.symbol, value: dec(m[2]), ...(m[1] ? { dia: true as const } : {}), ...(m[3] ? { mod: m[3] === "CZ" ? ("CZ" as const) : RING[m[3]] } : {}), datums: e.form ? [] : ds! });
      if (!ok || (e.form && g.datum)) text("geometrical tolerance", all);
    }
    const ra = /^(R[a-z]+)\s*(\d+(?:[.,]\d+)?)$/.exec(f.ra ?? "");
    if (ra) items.push({ t: "ra", param: ra[1], value: dec(ra[2]) });
    else if (f.ra) text("surface roughness", f.ra);
    if (f.thread) text("thread", f.thread);
    if (f.seat) text("seat", "seating face");
    for (const t of f.treat) text(t.what === "heat" ? "heat treatment" : "surface treatment", t.text);
    for (const n of f.note) text("note", n);
    if (items.length) groups.push({ faces: l, items });
  }
  const part: PmiPlan["part"] = [];
  const add = (name: string, value: string | undefined) => value && part.push({ t: "text", name, value });
  add("general tolerance", doc.mbd?.general?.tol);
  add("general roughness", doc.mbd?.general?.ra);
  for (const m of doc.functional ?? []) {
    if (m.kind === "condition") add("technical condition", [m.text, m.place, m.operation, m.check].filter(Boolean).join(" | "));
    else if (m.profile && m.tol) add("profile tolerance", `${doc.features.find((f) => f.id === m.profile)?.name ?? m.profile}: ${m.tol}`);
  }
  return { groups, part, lost };
}

const n = (v: number) => String(r6(v));
const F = (l: readonly number[]) => [...l].sort((a, b) => a - b).map((i) => `F${i + 1}`).join("+");
const rangeKey = (r: PmiRange) => ("fit" in r ? `${r.fit.letter}${r.fit.grade} ${r.fit.hole ? "hole" : "shaft"}` : `${n(r.lower)}..${n(r.upper)}`);
const datumKey = (d: PmiDatumRef) => d.map((x) => x.l + (x.m ? `(${x.m})` : "")).join("-");
/** jednoznačný zápis údaje: stejný z modelu i ze souboru */
export function itemKey(faces: readonly number[], x: PmiItem): string {
  const at = faces.length ? F(faces) : "part";
  switch (x.t) {
    case "size":
      return `${at} diameter ${n(x.nominal)} ${rangeKey(x.range)}`;
    case "dist":
      return `${at} distance ${n(x.nominal)} from ${F(x.from)} ${rangeKey(x.range)}`;
    case "gtol":
      return `${at} ${GTOL_ENTITY[x.sym].name} ${x.dia ? "Ø" : ""}${n(x.value)}${x.mod ? `(${x.mod})` : ""}${x.datums.map((d) => ` ${datumKey(d)}`).join("")}`;
    case "datum":
      return `${at} datum ${x.label}`;
    case "ra":
      return `${at} ${x.param} ${n(x.value)}`;
    case "text":
      return `${at} text ${x.name}: ${x.value}`;
  }
}
export const planKeys = (p: PmiPlan): { key: string; text: boolean }[] => [...p.groups.flatMap((g) => g.items.map((x) => ({ key: itemKey(g.faces, x), text: x.t === "text" }))), ...p.part.map((x) => ({ key: itemKey([], x), text: true }))];
