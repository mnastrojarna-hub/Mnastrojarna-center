/**
 * AU28-15: zadání podle čísla plochy (F8) platí jen dokud F8 zůstává toutéž plochou. K úloze se proto uloží, jaké plochy čísla
 * znamenala; po změně modelu se porovnají a přečíslovaná plocha výpočet zastaví – jinak by síla tiše přešla na jiné místo.
 */
import type { FaceLite } from "../agent";
import type { Vec3 } from "../types";

export type FaceMarks = { count: number; of: Record<string, { s: string; n?: Vec3 }> };

/** čísla ploch v zadání: položky pravidel F8, F3;F5 */
export function facesIn(cmd: unknown): string[] {
  const out = new Set<string>();
  const walk = (v: unknown): void => {
    if (typeof v === "string") {
      if (/^f\d+(?:[;,]f\d+)*$/i.test(v)) for (const p of v.toUpperCase().split(/[;,]/)) out.add(p);
    } else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(cmd);
  return [...out];
}

const mark = (f: FaceLite): FaceMarks["of"][string] => ({ s: f.planar ? "plane" : (f.surface ?? "?"), ...(f.planar && f.normal ? { n: f.normal.map((v) => Math.round(v * 1e4) / 1e4 + 0) as Vec3 } : {}) });

export function markFaces(cmd: unknown, faces: readonly FaceLite[]): FaceMarks | undefined {
  const names = facesIn(cmd);
  if (!names.length) return undefined;
  const of: FaceMarks["of"] = {};
  for (const name of names) {
    const f = faces[Number(name.slice(1)) - 1];
    if (f) of[name] = mark(f);
  }
  return { count: faces.length, of };
}

/** plochy zadání, které v současném modelu už nejsou tytéž; prázdné = zadání platí */
export function movedFaces(m: FaceMarks | undefined, faces: readonly FaceLite[]): string[] {
  if (!m) return [];
  if (faces.length !== m.count) return Object.keys(m.of);
  return Object.entries(m.of)
    .filter(([name, was]) => JSON.stringify(mark(faces[Number(name.slice(1)) - 1])) !== JSON.stringify(was))
    .map(([name]) => name);
}

/** číslo plochy z okna (od 0) → zápis textu F1 */
export const named = <T>(cmd: T): T => {
  const walk = (v: unknown, key?: string): unknown =>
    Array.isArray(v) ? v.map((x) => walk(x, key)) : typeof v === "string" && RULES.has(key ?? "") && /^\d+$/.test(v) ? `F${Number(v) + 1}` : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)])) : v;
  return walk(cmd) as T;
};
const RULES = new Set(["rule", "fixed", "slide"]);
