/**
 * LT28-13 – pravé křídlo jako nosník vetknutý u trupu: posouvající síla, ohyb a krut z pásů vztlaku, hmot a podvozku.
 * Osa nosníku jde středem mezi nosníky (mezi 15 a 60 % hloubky, když nosníky nejsou). Složky se berou kolmo k šikmé ose.
 */
import { rootOf, sparsOf } from "../w28drak/box";
import { cutAt, spanOf, stations, type Craft, type Cut, type Surf, type V3 } from "../w28drak/craft";
import type { AirStrip } from "./air";
import { G } from "./envelope";

/** hmota na pravém křídle; `y` = rozložená rovnoměrně od–do, `chord` = úměrně hloubce po celém křídle */
export type WingMass = { name: string; kg: number; at: V3; y?: [number, number]; chord?: boolean };
export type Force = { at: V3; f: V3; m?: V3; half?: number };
export type Axis = { s: number; p: V3; /** jednotkový směr osy ke konci křídla, kolmo nahoru, dozadu */ e: V3; u: V3; h: V3; /** kosinus šípu osy */ cos: number; cut: Cut };
export type Resultant = { s: number; y: number; /** N, N·m: posouvající síla nahoru, ohyb (kladný táhne spodek), krut (kladný zvedá náběžnou hranu), tah podél osy */ V: number; M: number; T: number; N: number };

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => a.map((v) => v / Math.hypot(...a)) as V3;

export const wingOf = (c: Craft): Surf | undefined => c.surfs.find((s) => s.kind === "wing");
/** místa nosníku od trupu ke konci křídla; zlomy úseků jsou mezi nimi */
export function axisOf(c: Craft, f: Surf, n = 48): Axis[] {
  const sts = stations(c, f);
  const [r, L] = [rootOf(c, f), spanOf(f)];
  const [a, b] = sparsOf(f);
  const marks = new Set<number>([r, L]);
  for (let i = 1; i < n; i++) marks.add(r + ((L - r) * i) / n);
  for (const q of sts) if (q.s > r + 1 && q.s < L - 1) marks.add(q.s);
  const at = (q: Cut): V3 => {
    const x = (a + b) / 2;
    const [u, l] = [q.p(x, true), q.p(x, false)];
    return [(q.le[0] + (u[0] + l[0]) / 2) / 1000, q.le[1] / 1000, (q.le[2] + (u[1] + l[1]) / 2) / 1000];
  };
  return [...marks].sort((p, q) => p - q).map((s) => {
    const cut = cutAt(sts, s);
    // směr osy v úseku, do kterého místo patří (na zlomu ten ke konci křídla)
    let i = 0;
    while (i < sts.length - 2 && s >= sts[i + 1].s - 1e-6) i++;
    const e = unit(sub(at(cutAt(sts, sts[i + 1].s, i)), at(cutAt(sts, sts[i].s, i))));
    const u = unit([-e[2] * e[0], -e[2] * e[1], 1 - e[2] * e[2]]);
    return { s, p: at(cut), e, u, h: cross(e, u), cos: e[1] / Math.hypot(e[0], e[1]), cut };
  });
}

/** setrvačné síly hmot při násobku n (dolů) */
export function inertia(c: Craft, f: Surf, list: readonly WingMass[], n: number): Force[] {
  const out: Force[] = [];
  const sts = stations(c, f);
  const L = spanOf(f);
  const put = (at: V3, kg: number, half?: number) => out.push({ at, f: [0, 0, -n * G * kg], ...(half ? { half } : {}) });
  for (const w of list) {
    if (!w.y && !w.chord) {
      put(w.at, w.kg);
      continue;
    }
    const [s0, s1] = w.y ? [w.y[0] * 1000 - f.at[1], w.y[1] * 1000 - f.at[1]] : [0, L];
    const N = 60;
    const bits = Array.from({ length: N }, (_, i) => cutAt(sts, Math.max(0, Math.min(L, s0 + ((s1 - s0) * (i + 0.5)) / N))));
    const sum = bits.reduce((v, q) => v + (w.chord ? q.chord : 1), 0);
    // těžiště hmoty zůstává, kde je v modelu: pásy se posunou po hloubce a výšce
    const mid = [0, 2].map((k) => bits.reduce((v, q) => v + ((w.chord ? q.chord : 1) * (q.le[k] + (k ? 0 : 0.4 * q.chord))) / sum, 0) / 1000);
    bits.forEach((q) => put([(q.le[0] + 0.4 * q.chord) / 1000 + w.at[0] - mid[0], q.le[1] / 1000, q.le[2] / 1000 + w.at[2] - mid[1]], (w.kg * (w.chord ? q.chord : 1)) / sum, (s1 - s0) / N / 2000));
  }
  return out;
}

export const airForces = (s: readonly AirStrip[]): Force[] => s.filter((t) => t.surf === "wing" && t.side === 1).map((t) => ({ at: t.at, f: t.f, m: t.m, half: t.half }));

/** výslednice sil za každým místem nosníku; pás, kterým řez prochází, se dělí */
export function resultants(ax: readonly Axis[], list: readonly Force[]): Resultant[] {
  return ax.map((a) => {
    const F: V3 = [0, 0, 0];
    const M: V3 = [0, 0, 0];
    for (const q of list) {
      const h = q.half ?? 0;
      const [y0, y1] = [q.at[1] - h, q.at[1] + h];
      if (y1 <= a.p[1] + 1e-9) continue;
      const cut = Math.max(y0, a.p[1]);
      const k = h ? (y1 - cut) / (2 * h) : 1;
      // zbytek pásu leží na čáře rovnoběžné s osou nosníku
      const dy = h ? (y1 + cut) / 2 - q.at[1] : 0;
      const at: V3 = [q.at[0] + (dy * a.e[0]) / a.e[1], q.at[1] + dy, q.at[2] + (dy * a.e[2]) / a.e[1]];
      const m = cross(sub(at, a.p), q.f);
      for (let i = 0; i < 3; i++) {
        F[i] += k * q.f[i];
        M[i] += k * (m[i] + (q.m?.[i] ?? 0));
      }
    }
    return { s: a.s, y: a.p[1], V: dot(F, a.u), M: dot(M, a.h), T: dot(M, a.e), N: dot(F, a.e) };
  });
}
