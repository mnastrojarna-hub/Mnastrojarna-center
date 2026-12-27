/**
 * Barvy ve STEP (MG27-10): čtení. Tělesa výrobku s jejich plochami v pořadí, v jakém je číslují plochy modelu (F1, F2 …),
 * a barvy ze STYLED_ITEM na tělese, skořepině nebo jednotlivé ploše.
 */
import { colorOfStyled, hasEntity, isRef, parseBody, repContext, typeOf, type StepIndex, type StepVal } from "../formats/step-tree";

const ref = (v: StepVal | undefined): number => (v !== undefined && isRef(v) ? v.ref : -1);
const refs = (v: StepVal | undefined): number[] => (Array.isArray(v) ? v.map(ref).filter((x) => x > 0) : []);

/** těleso (nebo skořepiny) výrobku: entita, její skořepiny, plochy v pořadí a kontext reprezentace */
export type StepItem = { id: number; shells: number[]; faces: number[]; ctx: number };

function shellFaces(ix: StepIndex, id: number, item: StepItem, depth = 0): void {
  if (!hasEntity(ix, id) || depth > 3) return;
  const a = parseBody(ix, id);
  const t = typeOf(ix, id);
  if (t === "ORIENTED_CLOSED_SHELL" || t === "ORIENTED_OPEN_SHELL") return shellFaces(ix, ref(a[2]), item, depth + 1);
  item.shells.push(id);
  const list = refs(a[1]);
  const oriented = list.length > 0 && typeOf(ix, list[0]) === "ORIENTED_FACE";
  for (const f of list) item.faces.push(oriented ? ref(parseBody(ix, f)[2]) : f);
}

/** tělesa výrobku z jeho reprezentace `rep` a reprezentací navázaných přes SHAPE_REPRESENTATION_RELATIONSHIP */
export function solidItems(ix: StepIndex, rep: number, geomRoots: readonly number[]): StepItem[] {
  const reps = new Set([rep]);
  for (const s of geomRoots)
    if (typeOf(ix, s) === "SHAPE_REPRESENTATION_RELATIONSHIP") {
      const a = parseBody(ix, s);
      reps.add(ref(a[2])).add(ref(a[3]));
    }
  const out: StepItem[] = [];
  const seen = new Set<number>();
  for (const r of reps) {
    if (!hasEntity(ix, r)) continue;
    for (const id of refs(parseBody(ix, r)[1])) {
      if (seen.has(id) || !hasEntity(ix, id)) continue;
      seen.add(id);
      const t = typeOf(ix, id);
      const item: StepItem = { id, shells: [], faces: [], ctx: 0 };
      const a = t === "MANIFOLD_SOLID_BREP" || t === "FACETED_BREP" || t === "BREP_WITH_VOIDS" || t === "SHELL_BASED_SURFACE_MODEL" ? parseBody(ix, id) : null;
      if (!a) continue;
      for (const sh of t === "SHELL_BASED_SURFACE_MODEL" ? refs(a[1]) : [ref(a[1]), ...refs(a[2])]) shellFaces(ix, sh, item);
      if (!item.faces.length) continue;
      item.ctx = repContext(ix, r);
      out.push(item);
    }
  }
  return out;
}

/** barvy entit: STYLED_ITEM / OVER_RIDING_STYLED_ITEM → stylovaný prvek (první nalezená platí) */
export function itemColors(ix: StepIndex): Map<number, string> {
  const out = new Map<number, string>();
  for (const t of ["STYLED_ITEM", "OVER_RIDING_STYLED_ITEM"])
    for (const id of ix.byType.get(t) ?? []) {
      const item = ref(parseBody(ix, id)[2]);
      if (item < 1 || out.has(item)) continue;
      const c = colorOfStyled(ix, id);
      if (c) out.set(item, c);
    }
  return out;
}

/** barvy ploch → barva celku (převažující, jen když barvu má každá plocha) a odlišné plochy */
export function splitBase(colors: readonly (string | undefined)[]): { color?: string; faces?: Record<number, string> } {
  const n = new Map<string, number>();
  let none = false;
  for (const c of colors) {
    if (c) n.set(c, (n.get(c) ?? 0) + 1);
    else none = true;
  }
  if (!n.size) return {};
  const color = none ? undefined : [...n].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  const faces: Record<number, string> = {};
  colors.forEach((c, i) => {
    if (c && c !== color) faces[i] = c;
  });
  return { ...(color ? { color } : {}), ...(Object.keys(faces).length ? { faces } : {}) };
}

/** barva dílu a barvy odlišných ploch podle pořadí ploch v souboru */
export function paintOfItems(ix: StepIndex, items: readonly StepItem[], styles: ReadonlyMap<number, string>): ReturnType<typeof splitBase> {
  const colors: (string | undefined)[] = [];
  for (const it of items) {
    const base = styles.get(it.id) ?? it.shells.map((s) => styles.get(s)).find(Boolean);
    for (const f of it.faces) colors.push(styles.get(f) ?? base);
  }
  return splitBase(colors);
}

/** tělesa souboru s jedním výrobkem (bez stromu sestavy) */
export function fileItems(ix: StepIndex): StepItem[] {
  const srr = ix.byType.get("SHAPE_REPRESENTATION_RELATIONSHIP") ?? [];
  const out = new Map<number, StepItem>();
  for (const id of ix.byType.get("SHAPE_DEFINITION_REPRESENTATION") ?? []) for (const it of solidItems(ix, ref(parseBody(ix, id)[1]), srr)) out.set(it.id, it);
  return [...out.values()];
}
