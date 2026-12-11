/**
 * Nezávislé ověření objemu pro testy A02 / A12 (vlna 25): objem nástroje uvnitř a vně rotačního náboje odhadnutý paprsky
 * rovnoběžnými s osou Z. Nástroj se vezme jako trojúhelníková síť (jádro dodá jen trojúhelníky), náboj se vůbec nebere
 * z jádra – průnik paprsku s nábojem se spočte přímo z obrysu náboje (úsečky a oblouky ve skice XZ, rotace kolem Z).
 * Žádná booleovská operace ani výpočet objemu jádra se nepoužije, takže odhad nemůže zopakovat chybu sjednocení.
 */
import type * as r from "replicad";
import type { SketchEntity, Vec2 } from "../types";

type Seg = { kind: "line"; a: Vec2; b: Vec2 } | { kind: "arc"; c: Vec2; rad: number; a0: number; sweep: number };

function arcOf(a: Vec2, b: Vec2, c: Vec2): Seg {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  const sq = (p: Vec2) => p[0] * p[0] + p[1] * p[1];
  const ux = (sq(a) * (b[1] - c[1]) + sq(b) * (c[1] - a[1]) + sq(c) * (a[1] - b[1])) / d;
  const uy = (sq(a) * (c[0] - b[0]) + sq(b) * (a[0] - c[0]) + sq(c) * (b[0] - a[0])) / d;
  const ang = (p: Vec2) => Math.atan2(p[1] - uy, p[0] - ux);
  const norm = (t: number) => ((t % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const a0 = ang(a);
  const ccwB = norm(ang(b) - a0);
  const ccwC = norm(ang(c) - a0);
  // přes b: proti směru hodinových ručiček, když b leží mezi a a c, jinak po směru
  const sweep = ccwB < ccwC ? ccwC : ccwC - 2 * Math.PI;
  return { kind: "arc", c: [ux, uy], rad: Math.hypot(a[0] - ux, a[1] - uy), a0, sweep };
}

/** obrys (x = poloměr, y = výška) → úseky */
export function profileSegs(ents: SketchEntity[]): Seg[] {
  return ents.flatMap((e): Seg[] => (e.type === "line" ? [{ kind: "line", a: e.a, b: e.b }] : e.type === "arc" ? [arcOf(e.a, e.b, e.c)] : []));
}

/** výšky, kde svislice x = rr protne obrys (seřazené) */
function crossings(segs: Seg[], rr: number): number[] {
  const zs: number[] = [];
  for (const s of segs) {
    if (s.kind === "line") {
      const [x0, y0] = s.a;
      const [x1, y1] = s.b;
      if (x0 === x1) continue; // svislá úsečka svislici neprotne (měří se mimo krajní poloměry)
      const t = (rr - x0) / (x1 - x0);
      if (t >= 0 && t < 1) zs.push(y0 + t * (y1 - y0));
    } else {
      const dx = rr - s.c[0];
      if (Math.abs(dx) > s.rad) continue;
      const h = Math.sqrt(s.rad * s.rad - dx * dx);
      for (const y of [s.c[1] + h, s.c[1] - h]) {
        const t = Math.atan2(y - s.c[1], dx);
        let rel = t - s.a0;
        if (s.sweep > 0) rel = ((rel % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        else rel = -(((-rel % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
        if (Math.abs(rel) <= Math.abs(s.sweep) && Math.sign(rel || s.sweep) === Math.sign(s.sweep)) zs.push(y);
      }
    }
  }
  return zs.sort((p, q) => p - q);
}

/** délka úseku [z0, z1] uvnitř rotačního tělesa s obrysem `segs` na poloměru rr */
function insideLength(segs: Seg[], rr: number, z0: number, z1: number): number {
  const zs = crossings(segs, rr);
  let len = 0;
  for (let i = 0; i + 1 < zs.length; i += 2) len += Math.max(0, Math.min(z1, zs[i + 1]) - Math.max(z0, zs[i]));
  return len;
}

/**
 * Objem nástroje (síť) uvnitř / vně rotačního tělesa paprsky ve směru Z na mřížce s krokem `h` (posunuté pseudonáhodně
 * uvnitř buňky, aby paprsek nešel přesně hranou sítě). `total` = objem nástroje ze sítě, `skipped` = paprsky s lichým počtem
 * průsečíků (vynechané).
 */
export function toolInsideRevolved(tool: r.Shape3D, profile: SketchEntity[], h = 0.2): { total: number; inside: number; outside: number; skipped: number; rays: number } {
  const m = tool.mesh({ tolerance: 0.005, angularTolerance: 0.05 });
  const V = m.vertices;
  const T = m.triangles;
  const [[x0, y0], [x1, y1]] = tool.boundingBox.bounds;
  const cell = 1;
  const nx = Math.ceil((x1 - x0) / cell) + 1;
  const ny = Math.ceil((y1 - y0) / cell) + 1;
  const bins: number[][] = Array.from({ length: nx * ny }, () => []);
  for (let t = 0; t < T.length; t += 3) {
    const xs = [V[3 * T[t]], V[3 * T[t + 1]], V[3 * T[t + 2]]];
    const ys = [V[3 * T[t] + 1], V[3 * T[t + 1] + 1], V[3 * T[t + 2] + 1]];
    const i0 = Math.floor((Math.min(...xs) - x0) / cell);
    const i1 = Math.floor((Math.max(...xs) - x0) / cell);
    const j0 = Math.floor((Math.min(...ys) - y0) / cell);
    const j1 = Math.floor((Math.max(...ys) - y0) / cell);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) bins[i * ny + j].push(t);
  }
  const segs = profileSegs(profile);
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  let total = 0;
  let inside = 0;
  let skipped = 0;
  let rays = 0;
  for (let x = x0; x < x1; x += h) {
    for (let y = y0; y < y1; y += h) {
      const px = x + h * (0.1 + 0.8 * rnd());
      const py = y + h * (0.1 + 0.8 * rnd());
      const bin = bins[Math.floor((px - x0) / cell) * ny + Math.floor((py - y0) / cell)];
      if (!bin?.length) continue;
      const zs: number[] = [];
      for (const t of bin) {
        const a = 3 * T[t];
        const b = 3 * T[t + 1];
        const c = 3 * T[t + 2];
        const ax = V[a] - px, ay = V[a + 1] - py;
        const bx = V[b] - px, by = V[b + 1] - py;
        const cx = V[c] - px, cy = V[c + 1] - py;
        const w0 = bx * cy - by * cx;
        const w1 = cx * ay - cy * ax;
        const w2 = ax * by - ay * bx;
        if ((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0)) {
          const s = w0 + w1 + w2;
          if (Math.abs(s) < 1e-15) continue; // svislý trojúhelník
          zs.push((w0 * V[a + 2] + w1 * V[b + 2] + w2 * V[c + 2]) / s);
        }
      }
      if (!zs.length) continue;
      rays++;
      zs.sort((p, q) => p - q);
      const uz = zs.filter((z, i) => i === 0 || z - zs[i - 1] > 1e-9);
      if (uz.length % 2) {
        skipped++;
        continue;
      }
      const rr = Math.hypot(px, py);
      for (let i = 0; i < uz.length; i += 2) {
        total += (uz[i + 1] - uz[i]) * h * h;
        inside += insideLength(segs, rr, uz[i], uz[i + 1]) * h * h;
      }
    }
  }
  return { total, inside, outside: total - inside, skipped, rays };
}
