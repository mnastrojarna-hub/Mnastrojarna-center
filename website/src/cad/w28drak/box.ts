/**
 * LT28-13 – tvar nosné kostry křídla: kde křídlo vystupuje z trupu, I profil nosníku a žebro v rovině řezu (mm). Bez jádra.
 * Šířky jsou zadané kolmo k nosníku, v řezu rovnoběžném s osou letadla se proto dělí kosinem šípu.
 */
import { tr } from "../i18n";
import { cutAt, FIT, ringAt, spanOf, stations, type Craft, type Cut, type Station, type Surf, type V2 } from "./craft";

/** podíly hloubky, mezi kterými skříň leží; bez zadaných nosníků mezi 15 a 60 % */
export const sparsOf = (f: Surf): [number, number] => (f.box ? [f.box.front / 100, f.box.rear / 100] : [0.15, 0.6]);

/** délka křídla, na které vystupuje z trupu: nejširší místo trupu přes hloubku skříně */
export function rootOf(c: Craft, f: Surf): number {
  if (!c.body) return 0;
  const sts = stations(c, f);
  const [a, b] = sparsOf(f);
  const L = spanOf(f);
  let s = 0;
  for (let it = 0; it < 6; it++) {
    const q = cutAt(sts, s);
    let y = 0;
    for (let i = -1; i <= 11; i++) {
      const x = a + ((b - a) * i) / 10;
      const r = ringAt(c.body, q.le[0] + x * q.chord);
      for (const up of [true, false]) {
        const z = (q.le[2] + q.p(Math.max(0, x), up)[1] - r.z) / (r.h / 2);
        if (Math.abs(z) < 1) y = Math.max(y, (r.w / 2) * Math.sqrt(1 - z * z));
      }
    }
    s = Math.max(0, Math.min(0.5 * L, y - f.at[1]));
  }
  return s;
}

/** rozměry pásnice: `t` = podíl délky od trupu ke konci */
export const capAt = (f: Surf, t: number): V2 => [0, 1].map((i) => f.box!.cap[i] + (f.box!.tip[i] - f.box!.cap[i]) * Math.max(0, Math.min(1, t))) as V2;

/** kosinus šípu nosníku ve zlomku hloubky x v úseku, kde řez leží */
export const sparCos = (q: Cut, x: number): number => {
  const [a, b] = [q.a, q.b].map((s: Station) => s.le[0] + x * s.chord);
  return Math.cos(Math.atan((b - a) / (q.b.s - q.a.s)));
};

/** hrana těsně pod potahem mezi zlomky hloubky u, v: úsečka, která nikde potah neprotne */
export function under(q: Cut, skin: number, u: number, v: number, up: boolean): [V2, V2] {
  const k = up ? -1 : 1;
  const at = (x: number): V2 => {
    const [p, n] = [q.p(Math.max(0, x - 0.002), up), q.p(x + 0.002, up)];
    const m = q.p(x, up);
    const L = Math.hypot(n[0] - p[0], n[1] - p[1]);
    // posun kolmo k povrchu, měřeno svisle
    return [m[0], m[1] + (k * skin * L) / Math.max(1e-9, Math.abs(n[0] - p[0]))];
  };
  const [a, b] = [at(u), at(v)];
  let worst = 0;
  for (let i = 1; i < 12; i++) {
    const m = at(u + ((v - u) * i) / 12);
    const z = a[1] + ((b[1] - a[1]) * (m[0] - a[0])) / (b[0] - a[0]);
    worst = Math.max(worst, k * (m[1] - z));
  }
  const d = k * (worst + FIT);
  return [[a[0], a[1] + d], [b[0], b[1] + d]];
}
const mid = ([a, b]: readonly [V2, V2], x: number): number => a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);

/** I profil nosníku ve zlomku hloubky x jako 12 bodů */
export function sparPts(q: Cut, f: Surf, x: number, t: number): V2[] {
  const cos = sparCos(q, x);
  const [w, h] = capAt(f, t);
  const half = w / cos / 2 / q.chord;
  const [U, D] = [under(q, f.skin, x - half, x + half, true), under(q, f.skin, x - half, x + half, false)];
  const c = (q.p(x, true)[0] + q.p(x, false)[0]) / 2;
  const [l, r] = [c - f.box!.web / cos / 2, c + f.box!.web / cos / 2];
  const pts: V2[] = [U[0], U[1], [U[1][0], U[1][1] - h], [r, mid(U, r) - h], [r, mid(D, r) + h], [D[1][0], D[1][1] + h], D[1], D[0], [D[0][0], D[0][1] + h], [l, mid(D, l) + h], [l, mid(U, l) - h], [U[0][0], U[0][1] - h]];
  if (!(pts[3][1] > pts[4][1] + 2) || !(pts[11][1] > pts[8][1] + 1)) throw new Error(tr("drak: pásnice nosníku {0} mm se do profilu na {1} % délky křídla nevejdou; zmenši jejich tloušťku na konci", h.toFixed(0), (100 * t).toFixed(0)));
  return pts;
}

/** výřez v okraji žebra pro průchozí podélník: od x do x, dno ve výšce y */
export type Notch = { x0: number; x1: number; y: number };
/** okraj žebra s výřezy; počet bodů závisí jen na počtu výřezů, aby se obě čela žebra spojila */
function notched(e: V2[], cuts: Notch[]): V2[] {
  const at = (x: number): V2 => {
    const i = Math.max(1, e.findIndex((p) => p[0] >= x));
    return [x, mid([e[i - 1], e[i]], x)];
  };
  const out: V2[] = [e[0]];
  const ends = [e[0][0], ...cuts.flatMap((n) => [n.x0, n.x1]), e[e.length - 1][0]];
  for (let i = 0; i < ends.length; i += 2) {
    const [a, b] = [ends[i], ends[i + 1]];
    if (!(b > a)) throw new Error(tr("drak: výřezy žebra pro podélníky se překrývají; zvětši hloubku křídla nebo zvol zjednodušenou konstrukci"));
    if (i) out.push([a, cuts[i / 2 - 1].y], at(a));
    out.push(at(a + (b - a) / 3), at(a + (2 * (b - a)) / 3));
    if (i / 2 < cuts.length) out.push(at(b), [b, cuts[i / 2].y]);
  }
  return [...out, e[e.length - 1]];
}

/** žebro mezi nosníky: pod potahem, s výřezy pro pásnice a průchozí podélníky (`cuts`: nahoře, dole) */
export function ribPts(q: Cut, f: Surf, t: number, cuts?: [Notch[], Notch[]]): V2[] {
  const [x0, x1] = sparsOf(f);
  const w = capAt(f, t)[0];
  const [F, R] = [sparPts(q, f, x0, t), sparPts(q, f, x1, t)];
  const e = 2 * FIT;
  // pootočený profil posouvá spodní pásnici proti horní
  const gap = (up: boolean): V2 => (up ? [F[1][0] + e, R[0][0] - e] : [F[6][0] + e, R[7][0] - e]);
  // zlomek hloubky, ve kterém povrch leží v místě x (u pootočeného profilu jiný nahoře a dole)
  const frac = (x: number, up: boolean): number => {
    let u = x / q.chord;
    for (let i = 0; i < 20; i++) u += (x - q.p(u, up)[0]) / q.chord;
    return u;
  };
  const K = 6;
  const edge = (up: boolean): V2[] => Array.from({ length: K }, (_, i) => {
    const [s, e1] = gap(up).map((x) => frac(x, up));
    const [u, v] = [s + ((e1 - s) * i) / K, s + ((e1 - s) * (i + 1)) / K];
    return under(q, f.skin, u, v, up);
  }).flatMap((s, i, all) => (i ? [[s[0][0], (up ? Math.min : Math.max)(s[0][1], all[i - 1][1][1])] as V2] : [s[0]]).concat(i === K - 1 ? [s[1]] : []));
  const [U, D] = ([true, false] as const).map((up, i) => (cuts?.[i].length ? notched(edge(up), cuts[i]) : edge(up)));
  const [Ue, De] = [U[U.length - 1][0], D[D.length - 1][0]];
  const [fw, rw] = [F[3][0] + FIT, R[10][0] - FIT];
  if (!(U[U.length - 1][0] - U[0][0] > w)) throw new Error(tr("drak: mezi nosníky nezbývá místo na žebra; zúži pásnice"));
  return [[fw, F[3][1] - e], [U[0][0], F[2][1] - e], ...U, [Ue, R[11][1] - e], [rw, R[10][1] - e], [rw, R[9][1] + e], [De, R[8][1] + e], ...D.reverse(), [D[D.length - 1][0], F[5][1] + e], [fw, F[4][1] + e]] as V2[];
}
