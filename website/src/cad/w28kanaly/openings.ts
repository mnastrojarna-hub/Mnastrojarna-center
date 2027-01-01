/**
 * Vlna 28, SI28-05 – otvory dílu, kterými může téct tekutina: v rovinné ploše každá vnitřní smyčka okraje (díra, drážka, kapsa).
 * Číslují se podle plochy a polohy, takže při stejném modelu zůstanou čísla stejná.
 */
import type { MeshData } from "../types";
import type { V3 } from "../w28tunel/job";

export type Opening = {
  /** pořadové číslo od 1, plocha s otvorem a sousední plochy uvnitř, hrany okraje (vše čísla jako v programu, od 1) */
  id: number;
  face: number;
  inner: number[];
  edges: number[];
  /** obrys v mm, střed, směr ven z dílu */
  loop: V3[];
  at: V3;
  out: V3;
  /** plocha mm², hydraulický průměr mm, kruh = průměr */
  area: number;
  dh: number;
  round?: number;
};
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** dvojnásobek orientované plochy obrysu kolem normály */
const twice = (p: V3[], n: V3): number => p.reduce((a, v, i) => a + dot(cross(sub(v, p[0]), sub(p[(i + 1) % p.length], p[0])), n), 0);

export function openingsOf(m: Pick<MeshData, "vertices" | "triangles" | "faceGroups" | "lines" | "edgeGroups">): Opening[] {
  const key = (p: ArrayLike<number>, o = 0) => `${Math.round(p[o] * 2000)},${Math.round(p[o + 1] * 2000)},${Math.round(p[o + 2] * 2000)}`;
  const at = (i: number): V3 => [m.vertices[3 * i], m.vertices[3 * i + 1], m.vertices[3 * i + 2]];
  /** hrana trojúhelníku v pořadí „od|do“ → plocha a protější vrchol */
  const side = new Map<string, { face: number; tip: V3 }>();
  const flat: { face: number; n: V3; loops: { p: V3[]; k: string[] }[] }[] = [];
  const nearby = new Map<number, Set<number>>();
  const borders: [string, string, number][] = [];
  for (let g = 0; g < m.faceGroups.length; g += 3) {
    const [start, count, face] = m.faceGroups.subarray(g, g + 3);
    const edge = new Map<string, [string, string]>();
    const pos = new Map<string, V3>();
    let n: V3 | null = null;
    let plane = true;
    for (let i = start; i < start + count; i += 3) {
      const p = [0, 1, 2].map((k) => at(m.triangles[i + k]));
      const k = p.map((q) => key(q));
      const c = cross(sub(p[1], p[0]), sub(p[2], p[0]));
      const l = Math.hypot(...c);
      if (!(l > 1e-12)) continue;
      const u = c.map((x) => x / l) as V3;
      if (!n) n = u;
      else if (l > 1e-6 && dot(n, u) < 1 - 1e-5) plane = false;
      for (let j = 0; j < 3; j++) {
        const [a, b] = [k[j], k[(j + 1) % 3]];
        if (a === b) continue;
        pos.set(a, p[j]);
        side.set(`${a}|${b}`, { face, tip: p[(j + 2) % 3] });
        if (edge.has(`${b}|${a}`)) edge.delete(`${b}|${a}`);
        else edge.set(`${a}|${b}`, [a, b]);
      }
    }
    for (const [a, b] of edge.values()) borders.push([a, b, face]);
    if (!plane || !n || edge.size < 6) continue;
    const next = new Map<string, string>();
    for (const [a, b] of edge.values()) next.set(a, b);
    const loops: { p: V3[]; k: string[] }[] = [];
    while (next.size) {
      const first = next.keys().next().value as string;
      const loop = { p: [] as V3[], k: [] as string[] };
      let k: string | undefined = first;
      while (k !== undefined && next.has(k)) {
        loop.p.push(pos.get(k)!);
        loop.k.push(k);
        const to: string = next.get(k)!;
        next.delete(k);
        k = to;
      }
      if (k === first && loop.k.length > 2) loops.push(loop);
    }
    if (loops.length > 1) flat.push({ face, n, loops });
  }
  const lines: { edge: number; keys: string[] }[] = [];
  for (let g = 0; g < m.edgeGroups.length; g += 3) {
    const [start, count, edge] = m.edgeGroups.subarray(g, g + 3);
    lines.push({ edge, keys: Array.from({ length: count }, (_, i) => key(m.lines, 3 * (start + i))) });
  }
  const out: Opening[] = [];
  const shut = new Set<string>(); // hrany okrajů otvorů: přes ně se z kanálu na vnější plochu nechodí
  for (const { face, n, loops } of flat)
    for (const { p: loop, k: keys } of loops) {
      // okraj plochy jde kolem normály kladně, otvory v ní opačně
      const a = -twice(loop, n) / 2;
      if (!(a > 1e-6)) continue;
      // díra pokračuje pod plochu, výstupek nad ni
      const inner = new Set<number>();
      let down = 0;
      keys.forEach((k, i) => {
        const s = side.get(`${keys[(i + 1) % keys.length]}|${k}`);
        if (!s) return;
        inner.add(s.face);
        down -= Math.sign(dot(sub(s.tip, loop[i]), n));
      });
      if (down <= 0) continue;
      keys.forEach((k, i) => shut.add(`${k}|${keys[(i + 1) % keys.length]}`).add(`${keys[(i + 1) % keys.length]}|${k}`));
      const len = loop.map((p, i) => Math.hypot(...sub(loop[(i + 1) % loop.length], p)));
      const around = len.reduce((x, v) => x + v, 0);
      const mid = [0, 1, 2].map((c) => loop.reduce((x, p, i) => x + ((p[c] + loop[(i + 1) % loop.length][c]) / 2) * len[i], 0) / around) as V3;
      const rad = loop.map((p) => Math.hypot(...sub(p, mid)));
      const [lo, hi] = [Math.min(...rad), Math.max(...rad)];
      const ks = new Set(keys);
      out.push({
        id: 0, face: face + 1, inner: [...inner].map((f) => f + 1).sort((x, y) => x - y),
        edges: lines.filter((e) => e.keys.length > 1 && e.keys.every((k) => ks.has(k))).map((e) => e.edge + 1),
        loop, at: mid, out: n, area: a, dh: (4 * a) / around, ...(hi - lo < 0.01 * hi && loop.length > 7 ? { round: 2 * hi } : {}),
      });
    }
  // schod uvnitř kanálu (zahloubení, osazení) není ústí ven: plochu, na kterou se dojde zevnitř, vynechat
  for (const [a, b, face] of borders) {
    const s = shut.has(`${a}|${b}`) ? undefined : side.get(`${b}|${a}`);
    if (!s || s.face === face) continue;
    let q = nearby.get(face);
    if (!q) nearby.set(face, (q = new Set()));
    q.add(s.face);
  }
  const inside = new Set<number>();
  const go = out.flatMap((o) => o.inner.map((f) => f - 1));
  while (go.length) {
    const f = go.pop()!;
    if (inside.has(f)) continue;
    inside.add(f);
    go.push(...(nearby.get(f) ?? []));
  }
  const real = out.filter((o) => !inside.has(o.face - 1));
  real.sort((a, b) => a.face - b.face || a.at[2] - b.at[2] || a.at[1] - b.at[1] || a.at[0] - b.at[0]);
  real.forEach((o, i) => (o.id = i + 1));
  return real;
}
/** víčko otvoru: vějíř kolem středu, normála ven */
export function capOf(o: Opening, by = 0): number[] {
  const go = (p: V3) => p.map((v, i) => v + by * o.out[i]);
  return o.loop.flatMap((p, i) => [...go(o.at), ...go(o.loop[(i + 1) % o.loop.length]), ...go(p)]);
}
/** navazující trubka stejného průřezu do délky `by` ven z dílu (normála do tekutiny) */
export function tubeOf(o: Opening, by: number): number[] {
  const go = (p: V3) => p.map((v, i) => v + by * o.out[i]);
  return o.loop.flatMap((p, i) => {
    const q = o.loop[(i + 1) % o.loop.length];
    return [...p, ...q, ...go(q), ...p, ...go(q), ...go(p)];
  });
}
