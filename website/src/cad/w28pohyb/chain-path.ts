/**
 * KT28-18: dráha řetězu / řemenu kolem kol v rovině – čistý výpočet. Kola jsou kružnice (roztečný poloměr) v pořadí oběhu proti
 * směru hodinových ručiček, napínák zvenku se obíhá opačně. Délka se měří v roztečích: na ozubeném kole připadá na jeden zub
 * úhel 2π/z (řetěz leží na roztečné kružnici tětivami), v přímém úseku délka p.
 */
import type { Vec2 } from "../types";

export type PathWheel = { c: Vec2; r: number; /** počet zubů; 0 = hladká kladka */ z: number; out?: boolean };
type Seg = { len: number; at: (t: number) => { p: Vec2; d: Vec2 }; wheel?: number; from?: number; sweep?: number };
export type ChainPath = { segs: Seg[]; /** délka v roztečích */ total: number; /** úhel, kterým dráha najíždí na první kolo */ start: number; /** opásání kol [rad] */ wrap: number[] };

const TAU = 2 * Math.PI;
const mod = (a: number) => ((a % TAU) + TAU) % TAU;
const at = (c: Vec2, r: number, a: number): Vec2 => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];

/** dráha; null = kola se překrývají nebo dráha nejde uzavřít */
export function chainPath(wheels: readonly PathWheel[], pitch: number): ChainPath | null {
  const n = wheels.length;
  if (n < 2) return null;
  // směr přímého úseku i → i+1: společná tečna, u které kolo leží vlevo (obíhá se kladně) nebo vpravo (napínák zvenku)
  const span = wheels.map((w, i) => {
    const q = wheels[(i + 1) % n];
    const dx = q.c[0] - w.c[0];
    const dy = q.c[1] - w.c[1];
    const D = Math.hypot(dx, dy);
    const k = (w.out ? -w.r : w.r) - (q.out ? -q.r : q.r);
    if (D <= Math.abs(k) + 1e-9) return null;
    return { a: Math.atan2(dy, dx) + Math.asin(k / D), len: Math.sqrt(D * D - k * k) };
  });
  if (span.some((s) => !s)) return null;
  const segs: Seg[] = [];
  const wrap: number[] = [];
  let start = 0;
  wheels.forEach((w, i) => {
    const s = w.out ? -1 : 1;
    const inn = span[(i + n - 1) % n]!;
    const out = span[i]!;
    // bod dotyku leží od středu ve směru −90° od pohybu (kolo vlevo), u napínáku opačně
    const from = mod(inn.a - (s * Math.PI) / 2);
    let sweep = mod(s * (out.a - inn.a));
    if (sweep > TAU - 1e-9) sweep = 0;
    if (i === 0) start = from;
    wrap.push(sweep);
    const perPitch = w.z ? TAU / w.z : pitch / w.r;
    if (sweep > 0) segs.push({ len: sweep / perPitch, wheel: i, from, sweep, at: (t) => { const a = from + s * t * perPitch; return { p: at(w.c, w.r, a), d: [-s * Math.sin(a), s * Math.cos(a)] }; } });
    const p0 = at(w.c, w.r, out.a - (s * Math.PI) / 2);
    const d: Vec2 = [Math.cos(out.a), Math.sin(out.a)];
    segs.push({ len: out.len / pitch, at: (t) => ({ p: [p0[0] + d[0] * t * pitch, p0[1] + d[1] * t * pitch], d }) });
  });
  // jeden oběh = součet opásání 360°; jinak se dráha kříží
  const turn = wheels.reduce((a, w, i) => a + (w.out ? -1 : 1) * wrap[i], 0);
  if (Math.abs(turn - TAU) > 1e-6) return null;
  return { segs, total: segs.reduce((a, s) => a + s.len, 0), start, wrap };
}

/** bod dráhy v `t` roztečích od najetí na první kolo (dokola) */
export function pathAt(P: ChainPath, t: number): { p: Vec2; d: Vec2 } {
  let x = ((t % P.total) + P.total) % P.total;
  for (const s of P.segs) {
    if (x <= s.len) return s.at(x);
    x -= s.len;
  }
  return P.segs[P.segs.length - 1].at(P.segs[P.segs.length - 1].len);
}
