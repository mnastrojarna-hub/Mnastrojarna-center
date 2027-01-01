/** LT28-07 – obrysy řezů draku v rovině řezu (mm): vnější obrys a obrys posunutý dovnitř o tloušťku stěny. Bez jádra. */
import { cosSpace, type Cut, type V2 } from "./craft";

/** druh řezu: `front` = od náběžné hrany po zadní stěnu, `aft` = pohyblivá část s kruhovým čelem kolem osy otáčení */
export type Kind = { k: "front"; to: number } | { k: "aft"; from: number };
export type Outline = { k: "front"; pts: V2[] } | { k: "aft"; up: V2[]; lo: V2[]; nose: V2 };

const DENSE = 260;
const N = 16;

export const hinge = (c: Cut, x: number): { o: V2; r: number } => {
  const [u, l] = [c.p(x, true), c.p(x, false)];
  return { o: [(u[0] + l[0]) / 2, (u[1] + l[1]) / 2], r: Math.hypot(u[0] - l[0], u[1] - l[1]) / 2 };
};

export function outline(c: Cut, kind: Kind): Outline {
  if (kind.k === "front") {
    const xs = cosSpace(N).map((x) => x * kind.to);
    return { k: "front", pts: [...[...xs].reverse().map((x) => c.p(x, true)), ...xs.slice(1).map((x) => c.p(x, false))] };
  }
  const xs = cosSpace(8).map((x) => kind.from + (1 - kind.from) * x);
  const h = hinge(c, kind.from);
  const [u, l] = [c.p(kind.from, true), c.p(kind.from, false)];
  const d = Math.hypot(u[0] - l[0], u[1] - l[1]) || 1;
  // čelo: půlkruh nad spojnicí horního a dolního bodu, dopředu
  return { k: "aft", up: xs.map((x) => c.p(x, true)), lo: xs.map((x) => c.p(x, false)), nose: [h.o[0] - ((u[1] - l[1]) / d) * h.r, h.o[1] + ((u[0] - l[0]) / d) * h.r] };
}

const distTo = (p: V2, poly: V2[]): number => {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return best;
};

/** hustá lomená čára téhož obrysu (kontrola plochy, posun stěny) */
export function dense(c: Cut, kind: Kind): { up: V2[]; lo: V2[]; nose: V2[] } {
  const a = kind.k === "front" ? 0 : kind.from;
  const b = kind.k === "front" ? kind.to : 1;
  const xs = cosSpace(DENSE).map((x) => a + (b - a) * x);
  const nose: V2[] = [];
  if (kind.k === "aft") {
    const h = hinge(c, kind.from);
    const l = c.p(kind.from, false);
    const a0 = Math.atan2(l[1] - h.o[1], l[0] - h.o[0]);
    for (let i = 1; i < 40; i++) nose.push([h.o[0] + h.r * Math.cos(a0 - (Math.PI * i) / 40), h.o[1] + h.r * Math.sin(a0 - (Math.PI * i) / 40)]);
  }
  return { up: xs.map((x) => c.p(x, true)), lo: xs.map((x) => c.p(x, false)), nose };
}

const offset = (side: V2[], t: number): V2[] =>
  side.map((p, i) => {
    const q = side[Math.min(side.length - 1, i + 1)];
    const o = side[Math.max(0, i - 1)];
    const d = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1;
    return [p[0] + ((q[1] - o[1]) / d) * t, p[1] - ((q[0] - o[0]) / d) * t];
  });

const resample = (side: V2[], x0: number, x1: number, n: number): V2[] =>
  cosSpace(n).map((s) => {
    const x = x0 + (x1 - x0) * s;
    let i = 1;
    while (i < side.length - 1 && side[i][0] < x) i++;
    const [a, b] = [side[i - 1], side[i]];
    return [x, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1)];
  });

/** obrys posunutý o `t` dovnitř (záporné = ven); null = dutina se nevejde */
export function inset(c: Cut, kind: Kind, t: number): Outline | null {
  const d = dense(c, kind);
  const poly: V2[] = [...d.up, ...[...d.lo].reverse(), ...d.nose];
  const ok = (p: V2) => t < 0 || distTo(p, poly) >= t * 0.995;
  // horní strana jde dozadu: vnitřek je vpravo od směru chodu, dolní vlevo
  const up = offset(d.up, t).filter(ok);
  const lo = offset(d.lo, -t).filter(ok);
  if (up.length < 12 || lo.length < 12) return null;
  const gapMin = t < 0 ? -Infinity : Math.max(t, Math.min(6, c.chord * 0.004));
  // zadní konec: kde je dutina ještě dost vysoká
  let x1 = Math.min(up[up.length - 1][0], lo[lo.length - 1][0]);
  const y = (s: V2[], x: number) => resample(s, x, x, 1)[0][1];
  while (x1 > up[0][0] && y(up, x1) - y(lo, x1) < gapMin) x1 -= c.chord * 0.002;
  if (kind.k === "front") {
    const rising = (s: V2[]) => s.filter((p, i) => !i || p[0] > Math.max(...s.slice(0, i).map((q) => q[0])));
    const [u, l] = [rising(up), rising(lo)];
    const x0 = Math.min(u[0][0], l[0][0]);
    const tip: V2 = [x0, (u[0][1] + l[0][1]) / 2];
    if (x1 - x0 < 4 * Math.abs(t)) return null;
    u.unshift(tip);
    l.unshift(tip);
    return { k: "front", pts: [...resample(u, x0, x1, N).reverse(), ...resample(l, x0, x1, N).slice(1)] };
  }
  const h = hinge(c, kind.from);
  const r = h.r - t;
  if (r < 8 || x1 - h.o[0] < 3 * r) return null;
  const x0 = h.o[0] + 0.02 * r;
  return { k: "aft", up: resample(up, x0, x1, 8), lo: resample(lo, x0, x1, 8), nose: [h.o[0] - r, h.o[1]] };
}

/** obrys jako uzavřená lomená čára (plocha řezu pro kontrolu objemu) */
export function area(c: Cut, kind: Kind): number {
  const d = dense(c, kind);
  const p = [...d.up, ...[...d.lo].reverse(), ...d.nose];
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return Math.abs(a) / 2;
}
