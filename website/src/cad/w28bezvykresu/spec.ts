/**
 * Údaje výroby u ploch (BD28-01): jeden zdroj pro model, výkres i STEP. Značky žijí v `doc.functional` (rozměr s tolerancí
 * = „functional“, základna, popis, úprava; drsnost, geometrické tolerance a dosedací plocha = „spec“), závit nese prvek díry /
 * závitu sám. Tady se z nich složí údaje každé plochy – čistá funkce nad seznamem ploch z jádra.
 */
import type { FaceLite } from "../agent";
import { threadByName } from "../defaults";
import { modelId } from "../doc-outputs";
import { parseZone } from "../drawing-fits";
import { holeDrillD } from "../hole-spec";
import { threadClassOf, threadsOfFeatures, withThreadClass } from "../thread-spec";
import type { CadDoc, Feature, FunctionalMark, Vec3 } from "../types";
import { specSig, tableOf } from "./sig";
import { rowOf, type Facts, type MbdDoc } from "./table";

type Hole = Extract<Feature, { type: "hole" }>;
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const AXIS: Record<string, Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
/** vzdálenost bodu od osy */
export const offAxis = (p: Vec3, o: Vec3, d: Vec3): number => {
  const w = sub(p, o);
  const t = dot(w, d);
  return Math.hypot(w[0] - t * d[0], w[1] - t * d[1], w[2] - t * d[2]);
};
const R_TOL = 0.005;

/** prvky, na které navazuje pole nebo zrcadlení – jejich kopie nemají vlastní polohu */
function copied(doc: CadDoc): (f: Feature) => boolean {
  const ids = new Set(doc.features.flatMap((f) => (f.type === "pattern" ? [f.featureId, ...(f.featureIds ?? [])] : f.type === "mirror" ? (f.featureIds ?? []) : [])));
  const all = doc.features.some((f) => !f.suppressed && f.type === "mirror" && !f.featureIds?.length);
  return (f) => all || ids.has(f.id);
}

/** stěny děr podle prvku Díra (vrtaný průměr, ne zahloubení): číslo plochy → prvek; pole a zrcadlení včetně */
export function holeFaces(doc: CadDoc, faces: readonly FaceLite[]): Map<number, Hole> {
  const out = new Map<number, Hole>();
  const holes = doc.features.filter((f): f is Hole => f.type === "hole" && !f.suppressed);
  if (!holes.length) return out;
  const isCopied = copied(doc);
  for (const f of faces) {
    const c = f.cyl;
    if (!c || c.cone || !c.inner) continue;
    const same = holes.filter((h) => Math.abs(holeDrillD(h) / 2 - c.r) < R_TOL && (h.dirDef || Math.abs(dot(AXIS[h.axis] ?? AXIS.Z, c.d)) > 0.9999));
    const at = same.find((h) => {
      const xyz = h.points?.length ? h.points.flatMap((p) => (p.kind === "xyz" ? [p.p as Vec3] : [])) : [h.position];
      return xyz.some((p) => offAxis(p, c.o, c.d) < 0.02);
    });
    // poloha odkazem (vrchol, střed hrany), kopie pole a zrcadlení: rozhoduje průměr a směr, jen když je takový prvek jediný
    const loose = at ? [] : same.filter((h) => isCopied(h) || h.points?.some((p) => p.kind !== "xyz"));
    const h = at ?? (loose.length === 1 ? loose[0] : undefined);
    if (h) out.set(f.index, h);
  }
  return out;
}

/** plochy téhož válce (díra rozdělená na dvě půlky, válec přerušený drážkou po délce) */
export function sameCylinder(faces: readonly FaceLite[], index: number): number[] {
  const a = faces.find((f) => f.index === index);
  const c = a?.cyl;
  if (!c || c.cone) return [index];
  return faces
    .filter((f) => f.cyl && !f.cyl.cone && f.cyl.inner === c.inner && Math.abs(f.cyl.r - c.r) < 1e-4 && Math.abs(dot(f.cyl.d, c.d)) > 1 - 1e-6 && offAxis(f.cyl.o, c.o, c.d) < 1e-3 && overlap(c, f.cyl))
    .map((f) => f.index);
}
/** leží válcová plocha na zadaném úseku osy (prvek Válec: počátek, směr, výška)? */
export function onSegment(c: NonNullable<FaceLite["cyl"]>, o: Vec3, d: Vec3, height: number): boolean {
  return Math.abs(dot(c.d, d)) > 1 - 1e-6 && offAxis(c.o, o, d) < 1e-3 && overlap({ ...c, o, d, h: [0, height] }, c);
}
function overlap(a: NonNullable<FaceLite["cyl"]>, b: NonNullable<FaceLite["cyl"]>): boolean {
  const s = dot(sub(b.o, a.o), a.d);
  const k = Math.sign(dot(a.d, b.d));
  const [b0, b1] = [s + k * b.h[0], s + k * b.h[1]].sort((x, y) => x - y);
  return Math.min(a.h[1], b1) - Math.max(a.h[0], b0) > 1e-3;
}

export type FactsResult = { facts: Map<number, Facts>; /** značky, jejichž plocha v nynějším modelu není známá */ lost: FunctionalMark[] };
const empty = (): Facts => ({ tol: [], gtol: [], datum: [], treat: [], note: [], marks: [] });

/** plochy, kterých se značka týká (prázdné = nedohledáno) */
export function markFaces(doc: CadDoc, m: FunctionalMark, faces: readonly FaceLite[], holes: ReadonlyMap<number, Hole>, rev = modelId(doc).rev): number[] {
  if (m.feature) {
    const own = [...holes].filter(([, h]) => h.id === m.feature).map(([i]) => i);
    if (own.length) return own;
    // prvek Válec / Trubka: jeho plášť, pokud je v dílu jediný takový
    const f = doc.features.find((x) => x.id === m.feature);
    if (f?.type === "cylinder" && !f.suppressed) {
      const l = faces.filter((x) => x.cyl && !x.cyl.cone && !x.cyl.inner && Math.abs(x.cyl.r - f.radius) < R_TOL);
      if (l.length && l.every((x) => sameCylinder(faces, l[0].index).includes(x.index))) return l.map((x) => x.index);
    }
    return [];
  }
  if (!m.face || (m.rev && m.rev !== rev) || !faces.some((f) => f.index === m.face!.index)) return [];
  return sameCylinder(faces, m.face.index);
}

/** údaje všech ploch dílu */
export function factsOf(doc: CadDoc, faces: readonly FaceLite[]): FactsResult {
  const facts = new Map<number, Facts>();
  const at = (i: number) => facts.get(i) ?? (facts.set(i, empty()), facts.get(i)!);
  const holes = holeFaces(doc, faces);
  const lost: FunctionalMark[] = [];
  const rev = modelId(doc).rev;
  const byIndex = new Map(faces.map((f) => [f.index, f]));
  for (const [i, h] of holes) if (h.kind === "tapped" && h.thread) at(i).thread = threadText(h);
  for (const t of threadsOfFeatures(doc.features)) {
    if (t.geometry !== "cosmetic" || t.positionRef) continue; // vymodelovaný závit má místo válce plochy zubů
    const d = t.dirDef ? (t.dirDef.kind === "axis" ? AXIS[t.dirDef.axis] : null) : AXIS[t.axis ?? "Z"];
    if (!d) continue;
    for (const f of faces) {
      const c = f.cyl;
      if (!c || c.cone || !!c.inner !== t.internal || Math.abs(dot(c.d, d)) < 0.9999 || offAxis(t.position, c.o, c.d) > 0.02) continue;
      const near = t.internal ? c.r < t.t.d / 2 + 0.02 && c.r > t.t.d / 2 - t.t.pitch : Math.abs(c.r - t.t.d / 2) < Math.max(0.2, t.t.pitch * 0.2);
      const s = dot(sub(t.position, c.o), c.d);
      const [a, b] = [s, s + t.length * Math.sign(dot(d, c.d))].sort((x, y) => x - y);
      if (near && Math.min(b, c.h[1]) - Math.max(a, c.h[0]) > 1e-3) at(f.index).thread = withThreadClass(t.designation, t.cls);
    }
  }
  for (const m of doc.functional ?? []) {
    if (m.kind === "condition" || m.profile) continue;
    const l = markFaces(doc, m, faces, holes, rev);
    if (!l.length) {
      lost.push(m);
      continue;
    }
    for (const i of l) {
      const f = at(i);
      f.marks.push(m);
      if (m.kind === "functional" && m.tol) {
        const z = parseZone(m.tol);
        const c = byIndex.get(i)?.cyl;
        f.tol.push({ text: m.tol, side: z ? (z.hole ? "hole" : "shaft") : c ? (c.inner ? "hole" : "shaft") : "other", ...(z ? { fit: m.tol } : {}) });
      } else if (m.kind === "datum" && m.label) f.datum.push(m.label);
      else if (m.kind === "note" && m.text) f.note.push(m.text);
      else if (m.kind === "treatment" && m.text) f.treat.push({ what: m.what ?? "surface", text: m.text });
      else if (m.kind === "spec") {
        if (m.ra) f.ra = m.ra;
        if (m.gtol) f.gtol.push(...m.gtol);
        if (m.seat) f.seat = true;
      }
    }
  }
  return { facts, lost };
}
export const threadText = (h: Hole): string => withThreadClass(threadByName(h.thread)?.name ?? h.thread ?? "", threadClassOf(h));

/** údaje plochy jedním řádkem: „H7 · Ra 0,8 · rovinnost 0,02 A“ */
export function factsText(f: Facts | undefined, gdtName: (s: Facts["gtol"][number]["symbol"]) => string, words: { seat: string; datum: string }): string {
  if (!f) return "";
  return [...f.tol.map((t) => t.text), f.thread, f.ra, ...f.gtol.map((g) => `${gdtName(g.symbol)} ${g.value}${g.datum ? ` ${g.datum.replace(/\|/g, " ")}` : ""}`), ...f.datum.map((d) => `${words.datum} ${d}`), f.seat ? words.seat : "", ...f.treat.map((t) => t.text), ...f.note.map((n) => `„${n}“`)]
    .filter(Boolean)
    .join(" · ");
}

/* ───────────────────────── obarvení ───────────────────────── */

export type Painted = { paint: NonNullable<MbdDoc["paint"]>; outside: number[]; lost: FunctionalMark[]; facts: Map<number, Facts> };

/** řádek tabulky pro každou plochu nynějšího modelu */
export function paintOf(doc: CadDoc, faces: readonly FaceLite[], table = tableOf(doc)): Painted {
  const { facts, lost } = factsOf(doc, faces);
  const id = modelId(doc);
  const out: Record<number, string> = {};
  const outside: number[] = [];
  for (const f of faces) {
    const r = rowOf(table, facts.get(f.index));
    if (r) out[f.index] = r.id;
    else if (facts.has(f.index)) outside.push(f.index);
  }
  return { paint: { sig: id.sig, rev: id.rev, spec: specSig(doc), faces: out, n: faces.length }, outside, lost, facts };
}
