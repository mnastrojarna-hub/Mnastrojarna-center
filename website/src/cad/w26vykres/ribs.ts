/**
 * Vlna 26, nález A1: žebro se v podélném řezu neřeže (ISO 128-50) – zůstane bez šraf a od tělesa ho dělí obrysová hrana.
 * Šrafy proto dává řez téhož dílu bez žeber (`withoutRibs` – kernel-ops postaví dokument s potlačenými žebry), hranici dává
 * řez samotného žebra (rozdíl obou těles). Žebro přeříznuté napříč (rovina kolmo k jeho tloušťce) se šrafuje dál.
 */
import type * as r from "replicad";
import type { FaceLoops } from "../drawing-views";
import type { CadDoc, Vec2, Vec3 } from "../types";

/** klíč tělesa bez žeber v `extra` listu (id dalších modelů na listu jsou vlastní řetězce, se zavináčem žádné) */
export const RIBLESS = "@w26-ribless";

/** dokument bez žeber (null = díl žebro nemá) */
export function withoutRibs(doc: CadDoc): CadDoc | null {
  if (doc.kind === "assembly" || !doc.features.some((f) => f.type === "rib" && !f.suppressed)) return null;
  return { ...doc, features: doc.features.map((f) => (f.type === "rib" ? { ...f, suppressed: true } : f)) };
}
/** největší tloušťka žeber dílu [mm] */
export const ribThickness = (doc: CadDoc): number => doc.features.reduce((m, f) => (f.type === "rib" && !f.suppressed ? Math.max(m, f.thickness) : m), 0);

type Sec = { view: { polys: { layer: string; pts: Vec2[] }[] }; loops: FaceLoops; whole?: { name: string; polys: Vec2[][] }[] };

/** úsečky hran plochy → uzavřený obrys (největší řetěz) */
export function chainLoop(edges: Vec2[][]): Vec2[] {
  const rest = edges.map((e) => [...e]);
  const near = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3;
  let best: Vec2[] = [];
  while (rest.length) {
    const c = rest.shift()!;
    for (let i = 0; i < rest.length; ) {
      const e = rest[i];
      const end = c[c.length - 1];
      if (near(e[0], end)) c.push(...e.slice(1));
      else if (near(e[e.length - 1], end)) c.push(...e.slice(0, -1).reverse());
      else {
        i++;
        continue;
      }
      rest.splice(i, 1);
      i = 0;
    }
    if (c.length > best.length) best = c;
  }
  return best;
}

const onPoly = (p: Vec2, l: readonly Vec2[]) =>
  l.some((b, i) => {
    if (!i) return false;
    const a = l[i - 1];
    const d: Vec2 = [b[0] - a[0], b[1] - a[1]];
    const n = d[0] * d[0] + d[1] * d[1] || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / n));
    return Math.hypot(a[0] + d[0] * t - p[0], a[1] + d[1] * t - p[1]) < 1e-2;
  });

/**
 * Řez s nešrafovanými žebry. `cut(tvar)` = řezné plochy tvaru v téže rovině, `k` = osa normály roviny řezu, `t` = tloušťka žebra.
 * null = rovina žádné žebro podélně neřeže (řez zůstane, jaký je).
 */
export function ribSection<T extends Sec>(full: T, shape: r.Shape3D, bare: r.Shape3D, k: number, t: number, cut: (s: r.Shape3D) => FaceLoops | null): T | null {
  const diff = shape.clone().cut(bare.clone()) as r.Shape3D;
  const solids = ((diff as unknown as { solids?: r.Shape3D[] }).solids ?? [diff]) as r.Shape3D[];
  const across: FaceLoops = [];
  const whole: Vec2[][] = [];
  const lines: Vec2[][] = [];
  for (const s of solids) {
    const [lo, hi] = s.boundingBox.bounds as [Vec3, Vec3];
    const loops = cut(s);
    if (!loops?.length) continue;
    if (hi[k] - lo[k] > t * 1.02 + 0.01) {
      across.push(...loops);
      continue;
    }
    for (const l of loops) {
      whole.push(chainLoop(l));
      // hranice žebra a tělesa: hrany, které na obraze ještě nejsou
      lines.push(...l.filter((e) => ![0.21, 0.5, 0.77].every((q) => {
        const i = Math.min(e.length - 2, Math.floor(q * (e.length - 1)));
        const f = q * (e.length - 1) - i;
        const m: Vec2 = [e[i][0] + (e[i + 1][0] - e[i][0]) * f, e[i][1] + (e[i + 1][1] - e[i][1]) * f];
        return full.view.polys.some((p) => p.layer === "visible" && onPoly(m, p.pts));
      })));
    }
  }
  if (!whole.length) return null;
  const base = cut(bare);
  if (!base) return null;
  return { ...full, loops: [...base, ...across], loopSolid: undefined, whole: [...(full.whole ?? []), { name: "žebro", polys: whole }], view: { ...full.view, polys: [...full.view.polys, ...lines.map((pts) => ({ layer: "visible", pts }))] } };
}
