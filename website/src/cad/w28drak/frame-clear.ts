/** LT28-15 – soustavy a kabina uvnitř trupu: podlaze a výztuhám v jejich cestě se udělá otvor, kde stojí skříň, díl podlahy odpadne. */
import type { V3 } from "./craft";
import type { Hole, Part } from "./outfit";

/** co v trupu stojí: trubky jako osa s poloměrem, skříně jako kvádr od rohu k rohu */
export type Inside = { boxes: [V3, V3][]; rods: Hole[] };

const GAP = 4;

export function insideOf(parts: readonly Part[]): Inside {
  const out: Inside = { boxes: [], rods: [] };
  for (const p of parts) {
    if (p.at?.rotation || p.group === "engine") continue;
    const o = p.at?.position ?? [0, 0, 0];
    const at = (v: readonly number[]) => v.map((x, i) => x + o[i]) as V3;
    for (const f of p.f as unknown as { type: string; mode?: string; position: V3; size?: V3; radius: number; height: number; dirDef?: { v: V3 } }[]) {
      if (f.mode === "cut" || f.mode === "intersect") continue;
      if (f.type === "box") out.boxes.push([at(f.position.map((v, i) => v - f.size![i] / 2)), at(f.position.map((v, i) => v + f.size![i] / 2))]);
      else if (f.type === "sphere") out.boxes.push([at(f.position.map((v) => v - f.radius)), at(f.position.map((v) => v + f.radius))]);
      else if (f.type === "cylinder" && f.dirDef) {
        const l = Math.hypot(...f.dirDef.v);
        out.rods.push({ a: at(f.position), b: at(f.position.map((v, i) => v + (f.dirDef!.v[i] * f.height) / l)), r: f.radius });
      }
    }
  }
  return out;
}

export const shiftInside = (q: Inside, by: V3): Inside => {
  const m = (v: V3) => v.map((x, i) => x - by[i]) as V3;
  return { boxes: q.boxes.map(([a, b]) => [m(a), m(b)]), rods: q.rods.map((h) => ({ ...h, a: m(h.a), b: m(h.b) })) };
};

/** co z vnitřku zasahuje do kvádru dílu: otvory, které v něm musí být, nebo null, když díl nemá místo */
export function probe(q: Inside, lo: V3, hi: V3): Hole[] | null {
  if (q.boxes.some(([a, b]) => a.every((v, i) => v < hi[i] + GAP && b[i] > lo[i] - GAP))) return null;
  return q.rods.flatMap((h) => {
    const r = h.r + GAP;
    let [s, e] = [0, 1];
    for (let i = 0; i < 3; i++) {
      const d = h.b[i] - h.a[i];
      const [u, v] = [lo[i] - r - h.a[i], hi[i] + r - h.a[i]];
      if (Math.abs(d) < 1e-9) { if (u > 0 || v < 0) return []; }
      else { s = Math.max(s, Math.min(u / d, v / d)); e = Math.min(e, Math.max(u / d, v / d)); }
    }
    if (s >= e) return [];
    const at = (t: number) => h.a.map((v, i) => Math.round((v + (h.b[i] - v) * t) * 1000) / 1000) as V3;
    const k = (2 * r) / Math.hypot(...h.b.map((v, i) => v - h.a[i]));
    return [{ a: at(s - k), b: at(e + k), r }];
  });
}
