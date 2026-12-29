/**
 * Výška povrchu pro díru bez souřadnice z (vlna 28, VE28-13): řada děr za sebou se dřív po každé díře celá znovu postavila
 * a zesíťovala, jen aby další díra našla povrch – 90 děr trvalo 44 s a čas rostl s druhou mocninou. Díra, která se okraje
 * nové díry nedotkne, výšku povrchu v jejím místě nezmění; stačí tedy těleso z doby před ní, a to je už spočítané.
 */
import { topAt } from "../agent";
import type { CadDoc, Feature, Vec3 } from "../types";

type Hole = Extract<Feature, { type: "hole" }>;
/** odstup okrajů, od kterého se díry berou jako nezávislé (mm) – odchylka sítě od kružnice je menší */
const GAP = 0.5;

const uv = (axis: Hole["axis"], p: Vec3): [number, number] => (axis === "X" ? [p[1], p[2]] : axis === "Y" ? [p[0], p[2]] : [p[0], p[1]]);

/** středy díry v rovině kolmé na osu; null = poloha nebo směr nejsou dané čísly */
function centers(f: Hole): [number, number][] | null {
  if (f.dirDef) return null;
  if (!f.points?.length) return (f as { positionRef?: unknown }).positionRef ? null : [uv(f.axis, f.position)];
  const out: [number, number][] = [];
  for (const q of f.points) {
    if (q.kind !== "xyz") return null;
    out.push(uv(f.axis, q.p));
  }
  return out;
}

/** největší poloměr, který díra na povrchu odebere (zahloubení, závit); null = neznámý */
function reach(f: Hole): number | null {
  const thread = f.thread ? Number(/\d+(?:[.,]\d+)?/.exec(f.thread)?.[0].replace(",", ".")) : 0;
  const d = Math.max(f.diameter, f.cbDiameter || 0, f.csDiameter ?? 0, thread);
  return Number.isFinite(d) && d > 0 ? d / 2 : null;
}

/** dokument bez posledních děr, které se nové díry `f` nedotknou; `doc` sám, když žádná taková na konci není */
export function docBeforeHoles(doc: CadDoc, f: Hole): CadDoc {
  const mine = centers(f);
  if (!mine || !(f.diameter > 0) || doc.activeConfig) return doc;
  const bound = new Set(Object.keys(doc.bindings ?? {}).map((k) => k.split(":")[0]));
  if (bound.has(f.id)) return doc;
  let n = doc.features.length;
  for (; n > 0; n--) {
    const g = doc.features[n - 1];
    if (g.type !== "hole" || g.axis !== f.axis || g.suppressed || bound.has(g.id)) break;
    const other = centers(g);
    const r = reach(g);
    if (!other || r === null) break;
    const far = r + f.diameter / 2 + GAP;
    if (other.some((a) => mine.some((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < far))) break;
  }
  return n && n < doc.features.length ? { ...doc, features: doc.features.slice(0, n) } : doc;
}

/** leží všechny středy díry na povrchu tělesa? */
export const onSurface = (mesh: Parameters<typeof topAt>[0], f: Hole): boolean => !!mesh && (centers(f) ?? []).every(([u, v]) => topAt(mesh, f.axis, u, v) !== null);
