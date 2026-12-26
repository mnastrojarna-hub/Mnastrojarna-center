/**
 * Vlna 27 (RZ27-01, 02, 03, 05) – z rozměrů tvaru díly plechu: přímky na neutrální ploše v prostoru a jejich rozvin.
 * Souřadnice: osa tvaru = Z, spodek z = 0. Rozvin se počítá na neutrální ploše (vzdálenost K·t od vnitřní strany).
 * Přesné tvary (válec, kužel, přechody, trubky) mají `exact: true`; koule a hladká váza nejdou rozvinout přesně, proto
 * nesou skutečnou největší odchylku `dev` od zadaného tvaru v mm.
 */
import { tr } from "../i18n";
import type { Vec2, Vec3 } from "../types";
import { box2, d2, facets, flattenStrip, hullError, isConvexCcw, inFrame, offsetApex, offsetProfile, polyArea, v3, zipper, type FlatRuling, type Frame, type Ruling } from "./geom";
import { fmt, type Clean, type Method, type ProfKind } from "./spec";

/** hrana dílu: šev (podélný spoj), spoj s dalším dílem, volný okraj */
export type Side = "seam" | "joint" | "rim";
/** poloha kusu v prostoru: otočení kolem Z [rad] */
export type Inst = number;
export type Hole = { p2: Vec2[]; p3: Vec3[] };
export type Piece = {
  name: string;
  count: number;
  strip: Ruling[];
  flat: FlatRuling[];
  sides: { a: Side; b: Side; start: Side; end: Side };
  holes: Hole[];
  exact: boolean;
  /** největší odchylka složeného tvaru od zadaného [mm] */
  dev: number;
  inst: Inst[];
  /** válcový / kuželový plášť, obecný pás, svislý dílek, kotouč */
  kind: "cyl" | "cone" | "strip" | "gore" | "disc";
  /** kotouč: poloměr */
  disc?: number;
  /** krajní trojúhelníkový dílek končí hrotem dole / nahoře (šířka 0) */
  tips?: [boolean, boolean];
  info: string[];
};
export type Built = {
  pieces: Piece[];
  exact: boolean;
  dev: number;
  notes: string[];
  /** skutečně použitý počet dílků (koule, váza) */
  n?: number;
  /** hladký zadaný tvar na neutrální ploše (z, r) – náhled kruhového přístřihu, kontrola */
  target?: Vec2[];
  strain?: { min: number; max: number };
};

/** přímek na celý obvod (dělitelné 12, 16, 24) – chyba obvodu ≈ 8·10⁻⁷ */
export const DENSE = 1440;
const TAU = 2 * Math.PI;
const rad = (g: number) => (g * Math.PI) / 180;

/** odsazení vnější, neutrální a vnitřní plochy od zadané [mm, + ven] */
export function offsets(c: Clean): { outer: number; neutral: number; inner: number } {
  const { t, k } = c.p;
  const outer = c.c.ref === "outer" ? 0 : c.c.ref === "mid" ? t / 2 : t;
  return { outer, inner: outer - t, neutral: outer - t + k * t };
}

const err = (s: string): never => {
  throw new Error(s);
};
const needWall = (ri: number) => {
  if (!(ri > 0)) err(tr("Plech je na tento průměr moc tlustý – vnitřní průměr by vyšel nulový nebo záporný."));
};

// ---------- profil kolem osy ----------

/** odsazení lomeného profilu (r, z) jdoucího zdola nahoru o `d` ven; v lomech na pokos, konce kolmo na plech, osa = konec */
export function offsetLine(p: Vec2[], d: number): Vec2[] {
  const nrm = p.slice(1).map((q, i): Vec2 => {
    const l = d2(p[i], q);
    return [(q[1] - p[i][1]) / l, -(q[0] - p[i][0]) / l];
  });
  const out = p.map((q, i): Vec2 => {
    const a = nrm[Math.max(0, i - 1)];
    const b = nrm[Math.min(nrm.length - 1, i)];
    const s = d / (1 + a[0] * b[0] + a[1] * b[1]);
    return [q[0] + (a[0] + b[0]) * s, q[1] + (a[1] + b[1]) * s];
  });
  // konec na ose (nulový průměr) nebo za osou → protnout s osou
  const toAxis = (e: number, i: number) => {
    if (p[e][0] > 1e-9 && out[e][0] >= 0) return;
    const q = out[e];
    const w = out[i];
    if (Math.abs(w[0] - q[0]) > 1e-12) out[e] = [0, q[1] + ((0 - q[0]) * (w[1] - q[1])) / (w[0] - q[0])];
  };
  toAxis(0, 1);
  toAxis(p.length - 1, p.length - 2);
  return out;
}

const revolveRulings = (lo: Vec2, hi: Vec2, from: number, to: number, n: number): Ruling[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const f = from + ((to - from) * i) / n;
    const c = Math.cos(f);
    const s = Math.sin(f);
    return { a: [lo[0] * c, lo[0] * s, lo[1]] as Vec3, b: [hi[0] * c, hi[0] * s, hi[1]] as Vec3 };
  });

/** přesný rozvin pláště rotačního kužele / válce vzorcem (výseč mezikruží, u válce obdélník) */
export function bandFlat(lo: Vec2, hi: Vec2, share: number, n: number): FlatRuling[] {
  const L = d2(lo, hi);
  const dr = lo[0] - hi[0];
  const arc = TAU * share;
  if (Math.abs(dr) < 1e-9 * L) return Array.from({ length: n + 1 }, (_, i) => ({ a: [lo[0] * arc * (i / n), 0], b: [lo[0] * arc * (i / n), L] }));
  const Ra = (lo[0] * L) / Math.abs(dr);
  const Rb = (hi[0] * L) / Math.abs(dr);
  const phi = (arc * Math.abs(dr)) / L;
  const up = dr > 0 ? -1 : 1; // vrchol nahoře / dole
  return Array.from({ length: n + 1 }, (_, i) => {
    const f = phi * (i / n - 0.5);
    const at = (R: number): Vec2 => [R * Math.sin(f), up * R * Math.cos(f) - up * Ra];
    return { a: at(Ra), b: at(Rb) };
  });
}

/** plášť jednoho kužele / válce; `parts` stejných kusů po obvodu */
function band(c: Clean, name: string, lo: Vec2, hi: Vec2, seam: number, sides: [Side, Side], dev = 0): Piece {
  const parts = c.p.parts;
  const n = DENSE / 24; // na kus: násobek 24 dílků
  const m = Math.max(24, Math.round((n * 24) / parts / 24) * 24);
  const cyl = Math.abs(lo[0] - hi[0]) < 1e-9 * d2(lo, hi);
  const off = offsets(c);
  const L = d2(lo, hi);
  const sl = (hi[1] - lo[1]) / L; // sklon: normála = (sl, …)
  const din = off.inner - off.neutral;
  const info: string[] = [];
  const ri = (r: number) => r + din * sl;
  if (cyl) info.push(tr("zakružit na vnitřní poloměr {0} mm", fmt(ri(lo[0]))));
  else {
    info.push(tr("zakružit kuželově: vnitřní poloměr dole {0} mm, nahoře {1} mm", fmt(Math.max(0, ri(lo[0]))), fmt(Math.max(0, ri(hi[0])))));
    const dr = Math.abs(lo[0] - hi[0]);
    info.push(tr("výseč: velký poloměr {0} mm, malý poloměr {1} mm, úhel {2}°", fmt((Math.max(lo[0], hi[0]) * L) / dr), fmt((Math.min(lo[0], hi[0]) * L) / dr), fmt((360 * dr) / L / parts, 3)));
  }
  return {
    name,
    count: parts,
    strip: revolveRulings(lo, hi, seam, seam + TAU / parts, m),
    flat: bandFlat(lo, hi, 1 / parts, m),
    sides: { a: sides[0], b: sides[1], start: "seam", end: "seam" },
    holes: [],
    exact: dev === 0,
    dev,
    inst: Array.from({ length: parts }, (_, i) => (TAU * i) / parts),
    kind: cyl ? "cyl" : "cone",
    info,
  };
}

const seamAng = (c: Clean, auto: number) => (c.c.seamPos === "angle" ? rad(c.p.seamAngle) : auto);

/** řada plášťů podle lomeného profilu na neutrální ploše */
function bands(c: Clean, prof: Vec2[], name: (i: number) => string, dev = 0): Piece[] {
  const out: Piece[] = [];
  for (let i = 0; i + 1 < prof.length; i++) {
    if (prof[i][0] < 1e-9 && prof[i + 1][0] < 1e-9) err(tr("Průměr nesmí být nulový dole i nahoře."));
    out.push(band(c, name(i), prof[i], prof[i + 1], seamAng(c, i % 2 ? Math.PI : 0), [i ? "joint" : "rim", i + 2 < prof.length ? "joint" : "rim"], dev));
  }
  return out;
}

/** monotónní kubická interpolace (PCHIP) – mezi zadanými body nic nepřestřelí */
export function pchip(x: number[], y: number[]): (u: number) => number {
  const n = x.length;
  const h = x.slice(1).map((v, i) => v - x[i]);
  const s = h.map((v, i) => (y[i + 1] - y[i]) / v);
  const m = y.map((_, i) => {
    if (n === 2) return s[0];
    if (i === 0 || i === n - 1) {
      const [h0, h1, s0, s1] = i ? [h[n - 2], h[n - 3], s[n - 2], s[n - 3]] : [h[0], h[1], s[0], s[1]];
      const e = ((2 * h0 + h1) * s0 - h0 * s1) / (h0 + h1);
      return e * s0 <= 0 ? 0 : s0 * s1 <= 0 && Math.abs(e) > 3 * Math.abs(s0) ? 3 * s0 : e;
    }
    if (s[i - 1] * s[i] <= 0) return 0;
    const w1 = 2 * h[i] + h[i - 1];
    const w2 = h[i] + 2 * h[i - 1];
    return (w1 + w2) / (w1 / s[i - 1] + w2 / s[i]);
  });
  return (u) => {
    let i = 0;
    while (i < n - 2 && u > x[i + 1]) i++;
    const t = (u - x[i]) / h[i];
    return y[i] * (1 + 2 * t) * (1 - t) ** 2 + h[i] * m[i] * t * (1 - t) ** 2 + y[i + 1] * t * t * (3 - 2 * t) - h[i] * m[i + 1] * t * t * (1 - t);
  };
}

/** zadaný profil (r, z) koule / vázy: vrcholy lomené čáry; `smooth` = hustě vzorkovaná křivka */
export function roundProfile(c: Clean): { pts: Vec2[]; smooth: boolean; r?: number } {
  if (c.shape === "koule") {
    const R = c.p.d / 2;
    for (const k of ["c1", "c2"]) if (c.p[k] > c.p.d) err(tr("Otvor nesmí být větší než průměr koule (stejně velký = polokoule)."));
    if (c.p.c1 >= c.p.d && c.p.c2 >= c.p.d) err(tr("Oba otvory jsou stejné jako průměr koule – z koule by nic nezbylo."));
    const f0 = -Math.acos(c.p.c1 / 2 / R);
    const f1 = Math.acos(c.p.c2 / 2 / R);
    const z0 = R * Math.sin(f0);
    const N = 960;
    return { smooth: true, r: R, pts: Array.from({ length: N + 1 }, (_, i): Vec2 => {
      const f = f0 + ((f1 - f0) * i) / N;
      const r = R * Math.cos(f);
      return [r < 1e-9 * R ? 0 : r, R * Math.sin(f) - z0];
    }) };
  }
  const p = c.points;
  if (p.length < 2) err(tr("Tabulka průměrů potřebuje aspoň dva řádky (výška a průměr)."));
  p.forEach(([h, d], i) => {
    if (!Number.isFinite(h) || !Number.isFinite(d)) err(tr("Tabulka průměrů: řádek {0} není číslo.", i + 1));
    if (d < 0) err(tr("Tabulka průměrů: průměr v řádku {0} je záporný.", i + 1));
    if (d === 0 && i > 0 && i < p.length - 1) err(tr("Tabulka průměrů: nulový průměr smí být jen úplně dole nebo úplně nahoře (řádek {0}).", i + 1));
    if (i && h - p[i - 1][0] < 0.01) err(tr("Tabulka průměrů: výšky musí odshora dolů v tabulce růst (řádek {0}: {1} po {2}).", i + 1, fmt(h), fmt(p[i - 1][0])));
  });
  if (p.length === 2 && p[0][1] === 0 && p[1][1] === 0) err(tr("Průměr nesmí být nulový dole i nahoře."));
  const z0 = p[0][0];
  const pts = p.map(([h, d]): Vec2 => [d / 2, h - z0]);
  if (c.c.curve === "line" || p.length === 2) return { pts, smooth: false };
  const u = [0];
  for (let i = 1; i < pts.length; i++) u.push(u[i - 1] + d2(pts[i - 1], pts[i]));
  const R = pchip(u, pts.map((q) => q[0]));
  const Z = pchip(u, pts.map((q) => q[1]));
  const per = Math.max(60, Math.round(960 / (pts.length - 1)));
  const out: Vec2[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) for (let k = 1; k <= per; k++) {
    const s = u[i - 1] + ((u[i] - u[i - 1]) * k) / per;
    out.push(k === per ? pts[i] : [Math.max(0, R(s)), Z(s)]);
  }
  return { pts: out, smooth: true };
}

const segDist = (p: Vec2, a: Vec2, b: Vec2) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
export const lineDist = (p: Vec2, q: Vec2[]) => {
  let m = Infinity;
  for (let i = 0; i + 1 < q.length; i++) m = Math.min(m, segDist(p, q[i], q[i + 1]));
  return m;
};

/** největší odchylka svislých dílků (n-boký tvar vyvážený kolem zadaného) od profilu, změřená na profilu */
export function goreDev(prof: Vec2[], n: number): number {
  const f = Math.PI / n;
  const k = (2 * Math.cos(f)) / (1 + Math.cos(f));
  const st = Math.max(1, Math.floor(prof.length / 80));
  const coarse = prof.filter((_, i) => i % Math.max(1, Math.floor(st / 4)) === 0 || i === prof.length - 1);
  let m = 0;
  for (let i = 0; i < prof.length; i += st) {
    const [r, z] = prof[i];
    m = Math.max(m, lineDist([k * r, z], coarse), lineDist([(k * r) / Math.cos(f), z], coarse));
  }
  return m;
}

function gores(c: Clean, prof: Vec2[], n: number): Piece {
  const f = Math.PI / n;
  const k = (2 * Math.cos(f)) / (1 + Math.cos(f));
  const tg = Math.tan(f);
  let s = 0;
  const all = prof.map(([r, z], i) => {
    if (i) s += Math.hypot(k * (r - prof[i - 1][0]), z - prof[i - 1][1]);
    return { r: k * r, z, s, w: k * r * tg };
  });
  const st = Math.max(1, Math.floor(prof.length / 480));
  const use = all.filter((_, i) => i % st === 0 || i === all.length - 1);
  return {
    name: tr("Svislý dílek"),
    count: n,
    strip: use.map((q) => ({ a: [q.r, Math.max(q.w, 1e-4), q.z], b: [q.r, -Math.max(q.w, 1e-4), q.z] })),
    flat: use.map((q) => ({ a: [q.w, q.s], b: [-q.w, q.s] })),
    sides: { a: "seam", b: "seam", start: "rim", end: "rim" },
    holes: [],
    exact: false,
    dev: goreDev(prof, n),
    inst: Array.from({ length: n }, (_, i) => (TAU * i) / n),
    kind: "gore",
    tips: [use[0].w < 1e-6, use[use.length - 1].w < 1e-6],
    info: [tr("dílek ohýbat jen po délce podle tvaru, napříč zůstává rovný"), tr("šířka dílku {0} mm, délka {1} mm", fmt(2 * Math.max(...use.map((q) => q.w))), fmt(s))],
  };
}

/** rozdělení hladkého profilu na pásy: hladově s odchylkou nejvýš `tol` */
function splitBands(p: Vec2[], tol: number): number[] {
  const dev = (i: number, j: number) => {
    let m = 0;
    const st = Math.max(1, Math.floor((j - i) / 60));
    for (let k = i + st; k < j; k += st) m = Math.max(m, segDist(p[k], p[i], p[j]));
    return m;
  };
  const idx = [0];
  while (idx[idx.length - 1] < p.length - 1) {
    const i = idx[idx.length - 1];
    let lo = i + 1;
    let hi = p.length - 1;
    // odchylka s délkou pásu roste → půlení; konec se ověří přímo
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (dev(i, mid) <= tol) lo = mid;
      else hi = mid - 1;
    }
    idx.push(lo);
  }
  return idx;
}
/**
 * Pásy hladkého profilu dynamickým programováním: pro daný počet (nebo nejmenší počet pro odchylku `tol`) nejmenší možná
 * největší odchylka a při ní co nejvyrovnanější délky – jinak by hladové dělení nechalo na konci neprakticky úzký pás.
 */
function bestBands(p: Vec2[], n: number, tol: number): number[] | null {
  const max = n || 40;
  if (max > 40) return null;
  const st = Math.max(1, Math.ceil((p.length - 1) / 192));
  const at = Array.from({ length: Math.floor((p.length - 1) / st) + 1 }, (_, i) => i * st);
  if (at[at.length - 1] !== p.length - 1) at.push(p.length - 1);
  const N = at.length;
  const len = [0];
  for (let i = 1; i < N; i++) len.push(len[i - 1] + d2(p[at[i]], p[at[i - 1]]));
  const dev = Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => {
    if (j <= i + 1 && st === 1) return 0;
    let m = 0;
    const s = Math.max(1, Math.floor((at[j] - at[i]) / 48));
    for (let k = at[i] + s; k < at[j]; k += s) m = Math.max(m, segDist(p[k], p[at[i]], p[at[j]]));
    return m;
  }));
  // nejmenší dosažitelná největší odchylka po k pásech
  const W = [at.map((_, j) => (j ? Infinity : 0))];
  let k = 0;
  while (k < max && (n || W[k][N - 1] > tol)) {
    const prev = W[k++];
    W.push(at.map((_, j) => {
      let b = Infinity;
      for (let i = k - 1; i < j; i++) b = Math.min(b, Math.max(prev[i], dev[i][j]));
      return b;
    }));
  }
  const top = n ? W[k][N - 1] : tol;
  if (!(W[k][N - 1] <= top)) return null;
  let sum = at.map((_, j) => (j ? Infinity : 0));
  const from: number[][] = [];
  for (let q = 0; q < k; q++) {
    const next = at.map(() => Infinity);
    const f = at.map(() => 0);
    for (let j = q + 1; j < N; j++) for (let i = q; i < j; i++) {
      if (dev[i][j] > top + 1e-12) continue;
      const s = sum[i] + (len[j] - len[i]) ** 2;
      if (s < next[j]) (next[j] = s), (f[j] = i);
    }
    sum = next;
    from.push(f);
  }
  const out = [N - 1];
  for (let q = k - 1; q >= 0; q--) out.unshift(from[q][out[0]]);
  return out.map((i) => at[i]);
}
/** pásy hladkého profilu pro daný počet, se stejně velkou odchylkou */
function nBands(p: Vec2[], n: number): number[] {
  let lo = 0;
  let hi = Math.max(...p.map((q) => segDist(q, p[0], p[p.length - 1])));
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (splitBands(p, m).length - 1 > n) lo = m;
    else hi = m;
  }
  let idx = splitBands(p, hi);
  // méně pásů, než bylo zadáno (skok počtu) → nejdelší rozpůlit
  while (idx.length - 1 < n) {
    let w = 0;
    for (let i = 1; i + 1 < idx.length; i++) if (idx[i + 1] - idx[i] > idx[w + 1] - idx[w]) w = i;
    if (idx[w + 1] - idx[w] < 2) break;
    idx = [...idx.slice(0, w + 1), (idx[w] + idx[w + 1]) >> 1, ...idx.slice(w + 1)];
  }
  return idx;
}
const bandDev = (p: Vec2[], idx: number[]) => {
  let m = 0;
  for (let s = 0; s + 1 < idx.length; s++) for (let k = idx[s] + 1; k < idx[s + 1]; k++) m = Math.max(m, segDist(p[k], p[idx[s]], p[idx[s + 1]]));
  return m;
};

function round(c: Clean): Built {
  const ref = roundProfile(c);
  const off = offsets(c);
  const inner = offsetLine(ref.pts, off.inner);
  if (inner.some((q, i) => i > 0 && i < inner.length - 1 && q[0] <= 0)) needWall(0);
  const prof = offsetLine(ref.pts, off.neutral);
  const m = c.c.method as Method;
  const notes: string[] = [];
  if (m === "gore") {
    let n = c.p.n;
    if (n && n < 3) err(tr("Svislých dílků musí být aspoň 3."));
    if (!n) {
      for (n = 3; n < 200 && goreDev(prof, n) > c.p.tol; ) n++;
      if (goreDev(prof, n) > c.p.tol) err(tr("Na odchylku {0} mm by bylo potřeba víc než 200 dílků – povolte větší odchylku.", fmt(c.p.tol, 3)));
      notes.push(tr("Počet dílků {0} navrhl program podle povolené odchylky {1} mm.", n, fmt(c.p.tol, 3)));
    }
    const g = gores(c, prof, n);
    return { pieces: [g], exact: false, dev: g.dev, notes, n, target: prof };
  }
  if (m === "band") {
    if (!ref.smooth) return { pieces: bands(c, prof, (i) => (prof.length === 2 ? tr("Plášť") : tr("Pás {0}", i + 1))), exact: true, dev: 0, notes, n: prof.length - 1, target: prof };
    let idx: number[];
    if (c.p.n) {
      if (c.p.n < 2) err(tr("Pásy musí být aspoň 2."));
      idx = bestBands(prof, c.p.n, 0) ?? nBands(prof, c.p.n);
    } else {
      // dělení počítá odchylku ve vzorcích; výsledek se ověří na celém profilu a při překročení se zpřísní
      idx = [1, 0.995, 0.98].map((q) => bestBands(prof, 0, c.p.tol * q)).find((q) => q && bandDev(prof, q) <= c.p.tol) ?? splitBands(prof, c.p.tol);
      if (idx.length > 201) err(tr("Na odchylku {0} mm by bylo potřeba víc než 200 dílků – povolte větší odchylku.", fmt(c.p.tol, 3)));
      notes.push(tr("Počet dílků {0} navrhl program podle povolené odchylky {1} mm.", idx.length - 1, fmt(c.p.tol, 3)));
    }
    const dev = bandDev(prof, idx);
    const pieces = bands(c, idx.map((i) => prof[i]), (i) => tr("Pás {0}", i + 1), dev);
    return { pieces, exact: false, dev, notes, n: pieces.length, target: prof };
  }
  // kruhový přístřih podle stejné plochy
  const blank = (p: Vec2[]): { D: number; min: number; max: number } => {
    let A = p[0][0] ** 2;
    let min = 0;
    let max = 0;
    for (let i = 1; i < p.length; i++) {
      A += (p[i][0] + p[i - 1][0]) * d2(p[i], p[i - 1]);
      const e = p[i][0] / Math.sqrt(A) - 1;
      min = Math.min(min, e);
      max = Math.max(max, e);
    }
    return { D: 2 * Math.sqrt(A), min, max };
  };
  const ends: [boolean, boolean] = [prof[0][0] < 1e-6, prof[prof.length - 1][0] < 1e-6];
  const flip = (p: Vec2[]) => [...p].reverse();
  let halves: Vec2[][];
  if (ends[0] && ends[1]) {
    const w = prof.reduce((b, q, i) => (q[0] > prof[b][0] ? i : b), 0);
    halves = [prof.slice(0, w + 1), flip(prof.slice(w))];
    notes.push(tr("Uzavřený tvar se dělá ze dvou polovin spojených na největším průměru."));
  } else halves = [ends[1] ? flip(prof) : prof];
  const bs = halves.map(blank);
  const same = bs.length === 2 && Math.abs(bs[0].D - bs[1].D) < 1e-3;
  if (halves.length === 1 && halves[0][0][0] > 1e-6) notes.push(tr("Přístřih počítá s plným rovným dnem o průměru {0} mm; otvor se vystřihne až po vytlačení.", fmt(2 * halves[0][0][0])));
  const strain = { min: Math.min(...bs.map((b) => b.min)), max: Math.max(...bs.map((b) => b.max)) };
  notes.push(tr("Kruhový přístřih je spočítaný ze stejné plochy při stejné tloušťce; po obvodu se plech stlačí až o {0} % a natáhne až o {1} %. Přídavek na ořez okraje si připočtěte.", fmt(-100 * strain.min, 1), fmt(100 * strain.max, 1)));
  const pieces = (same ? [bs[0]] : bs).map((b, i): Piece => ({
    name: tr("Kruhový přístřih"),
    count: same ? 2 : 1,
    strip: [],
    flat: [],
    sides: { a: "rim", b: "rim", start: "rim", end: "rim" },
    holes: [],
    exact: false,
    dev: 0,
    inst: [0],
    kind: "disc",
    disc: b.D / 2,
    info: [tr("průměr přístřihu {0} mm", fmt(b.D)), ...(bs.length === 2 && !same ? [i ? tr("horní polovina") : tr("dolní polovina")] : [])],
  }));
  return { pieces, exact: false, dev: 0, notes, n: 1, target: prof, strain };
}

// ---------- přechod dvou profilů ----------

/** profil proti směru hodin kolem [0, 0] */
export function profile(kind: ProfKind, a: number, b: number, r: number, n: number, rot: number): Vec2[] {
  let p: Vec2[];
  if (kind === "circle" || kind === "ellipse") {
    const rb = kind === "circle" ? a : b;
    p = Array.from({ length: DENSE }, (_, i) => [(a / 2) * Math.cos((TAU * i) / DENSE), (rb / 2) * Math.sin((TAU * i) / DENSE)]);
  } else if (kind === "poly") p = Array.from({ length: n }, (_, i) => [(a / 2) * Math.cos((TAU * i) / n), (a / 2) * Math.sin((TAU * i) / n)]);
  else {
    if (2 * r > Math.min(a, b) + 1e-9) err(tr("Zaoblení rohů {0} mm je větší než polovina kratší strany.", fmt(r)));
    const w = a / 2 - r;
    const h = b / 2 - r;
    const q = DENSE / 4;
    p = [];
    for (const [i, [cx, cy]] of ([[w, h], [-w, h], [-w, -h], [w, -h]] as Vec2[]).entries()) {
      if (r < 1e-9) p.push([cx, cy]);
      else for (let k = 0; k <= q; k++) p.push([cx + r * Math.cos((Math.PI / 2) * (i + k / q)), cy + r * Math.sin((Math.PI / 2) * (i + k / q))]);
    }
    p = p.filter((v, i) => d2(v, p[(i + 1) % p.length]) > 1e-9);
  }
  const cs = Math.cos(rad(rot));
  const sn = Math.sin(rad(rot));
  return rot ? p.map(([x, y]): Vec2 => [x * cs - y * sn, x * sn + y * cs]) : p;
}

/** bod obrysu ve směru `ang` ze středu; chybí-li, vloží ho. Vrací mnohoúhelník a index bodu. */
export function pointAt(p: Vec2[], ctr: Vec2, ang: number): { p: Vec2[]; i: number } {
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  let best = 0;
  let bt = -Infinity;
  let at: Vec2 = p[0];
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const det = ex * dy - ey * dx;
    if (Math.abs(det) < 1e-15) continue;
    const s = ((ctr[0] - a[0]) * dy - (ctr[1] - a[1]) * dx) / det;
    const t = Math.abs(dx) > Math.abs(dy) ? (a[0] + s * ex - ctr[0]) / dx : (a[1] + s * ey - ctr[1]) / dy;
    if (s >= -1e-12 && s <= 1 + 1e-12 && t > bt) {
      bt = t;
      best = i;
      at = [a[0] + s * ex, a[1] + s * ey];
    }
  }
  if (d2(at, p[best]) < 1e-6) return { p, i: best };
  if (d2(at, p[(best + 1) % p.length]) < 1e-6) return { p, i: (best + 1) % p.length };
  return { p: [...p.slice(0, best + 1), at, ...p.slice(best + 1)], i: best + 1 };
}

export type Trans = { A: Vec2[]; B: Vec2[]; fa: Frame; fb: Frame };
type Loop = { A: Vec2[]; B: Vec2[]; apex: Vec3 | null };
/** oba profily posunuté o `d` podél normál plochy mezi nimi */
function shift(T: Trans, L: Loop, d: number): Loop {
  if (Math.abs(d) < 1e-12) return L;
  const fs = facets(zipper(L.A.map((p) => inFrame(T.fa, p)), L.apex ? [L.apex] : L.B.map((p) => inFrame(T.fb, p))));
  const A = offsetProfile(fs, T.fa, d);
  if (!A.length) needWall(0);
  if (L.apex) return { A, B: L.B, apex: offsetApex(fs, d).p };
  const B = offsetProfile(fs, T.fb, d);
  if (!B.length) needWall(0);
  return { A, B, apex: null };
}
/**
 * Plocha přechodu ve vzdálenosti `s` od vnitřní strany plechu (0 = vnitřní, t = vnější). Vychází se z vnitřní plochy, kde
 * jsou rohy ostré; směrem ven se roh zaobluje poloměrem s – jako u skutečně ohnutého plechu, takže tloušťka je všude stejná.
 * `seam` = úhel švu kolem středu spodního profilu (null = navrhnout), `parts` = na kolik kusů dělit.
 */
export function transitionStrip(T: Trans, c: Clean, s: number, seam: number | null, parts = 1, extra: number[] = []): { strip: Ruling[]; cuts: number[] } {
  const inner = shift(T, { A: T.A, B: T.B, apex: T.B.length === 1 ? inFrame(T.fb, T.B[0]) : null }, offsets(c).inner);
  const L = shift(T, inner, s);
  let A = L.A;
  const { B, apex } = L;
  const ctr = (p: Vec2[]): Vec2 => {
    const [lo, hi] = box2(p);
    return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
  };
  const ca = ctr(A);
  const top: Vec3[] = apex ? [apex] : B.map((p) => inFrame(T.fb, p));
  // šev „navrhnout“: nejkratší přímka z povolených míst (středy stran mnohoúhelníku, jinak kdekoli)
  let ang = seam ?? 0;
  if (seam === null) {
    const few = T.A.length <= 24;
    const cand: Vec2[] = few ? A.map((p, i) => [(p[0] + A[(i + 1) % A.length][0]) / 2, (p[1] + A[(i + 1) % A.length][1]) / 2]) : A.filter((_, i) => i % 8 === 0);
    // u mnohoúhelníku jen skutečné strany (ne krátké úseky po odsazení)
    const long = few ? Math.max(...A.map((p, i) => d2(p, A[(i + 1) % A.length]))) : 0;
    let bd = Infinity;
    cand.forEach((p, i) => {
      if (few && d2(A[i], A[(i + 1) % A.length]) < 0.2 * long) return;
      const q = inFrame(T.fa, p);
      let m = Infinity;
      for (const b of top) m = Math.min(m, v3.dist(q, b));
      if (m < bd - 1e-6) {
        bd = m;
        ang = Math.atan2(p[1] - ca[1], p[0] - ca[0]);
      }
    });
  }
  const marks = [...Array.from({ length: parts }, (_, k) => ang + (TAU * k) / parts), ...extra];
  for (const m of marks) A = pointAt(A, ca, m).p;
  const at = marks.slice(0, parts).map((m) => pointAt(A, ca, m).i);
  const strip = zipper(A.map((p) => inFrame(T.fa, p)), top, at[0]);
  // indexy přímek dělení: první přímka, která vychází z bodu dělení, nejkratší z nich
  const cuts = at.map((ai, k) => {
    if (!k) return 0;
    const P = inFrame(T.fa, A[ai]);
    let b = -1;
    strip.forEach((r, i) => {
      if (v3.dist(r.a, P) < 1e-9 && (b < 0 || v3.dist(r.a, r.b) < v3.dist(strip[b].a, strip[b].b) - 1e-9)) b = i;
    });
    return b;
  });
  return { strip, cuts: [...cuts, strip.length - 1] };
}

const Z0: Frame = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0] };

/** profily přechodových tvarů (zadané rozměry) */
export function transOf(c: Clean): Trans {
  const p = c.p;
  if (c.shape === "vystredny" || c.shape === "kalhoty") {
    const e = c.shape === "kalhoty" ? p.a / 2 : p.e;
    return { A: profile("circle", p.d1, 0, 0, 0, 0), B: p.d2 === 0 ? [[0, 0]] : profile("circle", p.d2, 0, 0, 0, 0), fa: Z0, fb: { ...Z0, o: [e, 0, p.h] } };
  }
  if (c.shape === "ctverec") return { A: profile("rect", p.a, p.b, p.r, 0, 0), B: profile("circle", p.d, 0, 0, 0, 0), fa: Z0, fb: { ...Z0, o: [p.e, p.ey, p.h] } };
  const s = rad(p.cut);
  return {
    A: profile(c.c.p1 as ProfKind, p.a, p.b, p.r, p.n1, p.rot),
    B: profile(c.c.p2 as ProfKind, p.a2, p.b2, p.r2, p.n2, p.rot2),
    fa: Z0,
    fb: { o: [p.e, p.ey, p.h], x: [Math.cos(s), 0, Math.sin(s)], y: [0, 1, 0] },
  };
}

/** přechod jde udělat z jednoho stočitelného pláště? jinak srozumitelná chyba */
export function checkTrans(T: Trans): void {
  if (!isConvexCcw(T.A) || (T.B.length > 1 && !isConvexCcw(T.B))) err(tr("Profil přechodu nesmí mít zářezy (musí být vypuklý) – rozdělte tvar na víc přechodů."));
  const A = T.A.map((p) => inFrame(T.fa, p));
  const B = T.B.map((p) => inFrame(T.fb, p));
  if (Math.min(...B.map((q) => q[2])) <= 1e-6) err(tr("Šikmý vršek zasahuje pod spodek – zvětšete výšku nebo zmenšete sklon."));
  const size = Math.max(...[...A, ...B].map((q) => v3.len(q)));
  if (hullError(zipper(A, B), A, B) > 1e-5 * size) err(tr("Mezi těmito tvary nejde udělat plášť bez zvlnění – zmenšete sklon nebo posun vršku."));
}

/** kus pásu jako samostatný díl; nakreslí se s prostřední přímkou svisle */
function stripPieces(c: Clean, name: string, strip: Ruling[], cuts: number[], sides: [Side, Side], extra: Partial<Piece> = {}): Piece[] {
  const k = cuts.length - 1;
  return Array.from({ length: k }, (_, i): Piece => {
    const s = strip.slice(cuts[i], cuts[i + 1] + 1);
    return {
      name: k > 1 ? tr("{0} – kus {1} z {2}", name, i + 1, k) : name,
      count: 1,
      strip: s,
      flat: upright(flattenStrip(s)),
      sides: { a: sides[0], b: sides[1], start: "seam", end: "seam" },
      holes: [],
      exact: true,
      dev: 0,
      inst: [0],
      kind: "strip",
      info: [],
      ...extra,
    };
  });
}
/** natočí rozvin tak, aby prostřední přímka stála svisle */
export function upright(f: FlatRuling[]): FlatRuling[] {
  const m = f[f.length >> 1];
  const l = d2(m.a, m.b);
  if (l < 1e-9) return f;
  const c = (m.b[1] - m.a[1]) / l;
  const s = (m.b[0] - m.a[0]) / l;
  const R = (p: Vec2): Vec2 => [(p[0] - m.a[0]) * c - (p[1] - m.a[1]) * s, (p[0] - m.a[0]) * s + (p[1] - m.a[1]) * c];
  return f.map((x) => ({ a: R(x.a), b: R(x.b) }));
}

// ---------- trubky ----------

/** plášť trubky s konci y0(θ), y1(θ) podél osy; `xf` převádí místní souřadnice (osa = z) do prostoru */
function tube(c: Clean, name: string, r: number, seam: number, y0: (f: number) => number, y1: (f: number) => number, xf: (p: Vec3) => Vec3, sides: [Side, Side]): Piece[] {
  const parts = c.p.parts;
  const n = Math.ceil(DENSE / parts / 24) * 24;
  const din = offsets(c).inner - offsets(c).neutral;
  return Array.from({ length: parts }, (_, k): Piece => {
    const f = Array.from({ length: n + 1 }, (_, i) => (TAU * (k + i / n)) / parts);
    return {
      name: parts > 1 ? tr("{0} – kus {1} z {2}", name, k + 1, parts) : name,
      count: 1,
      strip: f.map((q) => {
        const w = seam + q;
        const at = (z: number) => xf([r * Math.cos(w), r * Math.sin(w), z]);
        return { a: at(y0(w)), b: at(y1(w)) };
      }),
      flat: f.map((q) => ({ a: [r * (q - (TAU * k) / parts), y0(seam + q)], b: [r * (q - (TAU * k) / parts), y1(seam + q)] })),
      sides: { a: sides[0], b: sides[1], start: "seam", end: "seam" },
      holes: [],
      exact: true,
      dev: 0,
      inst: [0],
      kind: "cyl",
      info: [tr("zakružit na vnitřní poloměr {0} mm", fmt(r + din))],
    };
  });
}

/** koleno: polovina úhlu jednoho segmentu a převod segmentu i do prostoru */
export function elbowGeo(c: Clean): { g: number; at: (i: number) => (p: Vec3) => Vec3 } {
  const { rs, seg } = c.p;
  const al = rad(c.p.ang);
  const g = al / (2 * (seg - 1));
  return {
    g,
    at: (i) => {
      const th = i === seg - 1 ? al : 2 * g * i;
      const cs = Math.cos(th);
      const sn = Math.sin(th);
      return (p) => [rs + (p[0] - rs) * cs + p[2] * sn, p[1], -(p[0] - rs) * sn + p[2] * cs];
    },
  };
}
function elbow(c: Clean): Piece[] {
  const { rs, seg, h2 } = c.p;
  const o = offsets(c);
  const ro = c.p.d / 2 + o.outer;
  const r = c.p.d / 2 + o.neutral;
  needWall(c.p.d / 2 + o.inner);
  const { g, at } = elbowGeo(c);
  if (g > rad(80)) err(tr("Na tento úhel je segmentů málo – přidejte segment."));
  const T = Math.tan(g);
  if ((seg > 2 && rs <= ro) || (rs - ro) * T + h2 <= 0) err(tr("Poloměr osy kolena musí být větší než poloměr trubky ({0} mm), jinak se segmenty uvnitř ohybu protnou.", fmt(ro)));
  const cut = (f: number) => (rs - r * Math.cos(f)) * T;
  const out: Piece[] = [];
  for (let i = 0; i < seg; i++) {
    const lo = i === 0 ? () => -h2 : (f: number) => -cut(f);
    const hi = i === seg - 1 ? () => h2 : cut;
    // šev střídavě uvnitř a vně ohybu: švy se nepotkají a rozviny do sebe na tabuli zapadnou
    out.push(...tube(c, tr("Segment {0}", i + 1), r, seamAng(c, i % 2 ? Math.PI : 0), lo, hi, at(i), [i ? "joint" : "rim", i < seg - 1 ? "joint" : "rim"]));
  }
  return out;
}

/** odbočka: průnik neutrálních ploch – bod na tvořicí čáře odbočky v úhlu f a jeho vzdálenost od osy podél odbočky */
export function branchGeo(c: Clean, R: number, r: number) {
  const al = rad(c.p.ang);
  const w: Vec3 = [Math.cos(al), 0, Math.sin(al)];
  const u: Vec3 = [Math.sin(al), 0, -Math.cos(al)];
  const xf = (p: Vec3): Vec3 => [p[0] * u[0] + p[2] * w[0], c.p.e + p[1], p[0] * u[2] + p[2] * w[2]];
  const s = (f: number) => {
    const y = c.p.e + r * Math.sin(f);
    return (Math.sqrt(Math.max(0, R * R - y * y)) - r * Math.cos(f) * u[2]) / w[2];
  };
  return { xf, s, at: (f: number) => xf([r * Math.cos(f), r * Math.sin(f), s(f)]) };
}
function branch(c: Clean): Piece[] {
  const { d1, d2: db, l, h, e, parts } = c.p;
  const o = offsets(c);
  if (2 * Math.abs(e) + db > d1 + 1e-9) err(tr("Odbočka přečnívá přes hlavní trubku: průměr odbočky a dvojnásobek posunu mimo osu nesmí dát víc než průměr hlavní trubky ({0} mm).", fmt(d1)));
  const R = d1 / 2 + o.neutral;
  const r = db / 2 + o.neutral;
  needWall(db / 2 + o.inner);
  const G = branchGeo(c, R, r);
  const N = DENSE;
  const ring = Array.from({ length: N + 1 }, (_, i) => G.at((TAU * i) / N));
  const smax = Math.max(...Array.from({ length: N }, (_, i) => G.s((TAU * i) / N)));
  if (h <= smax + 0.5) err(tr("Odbočka je krátká: od osy hlavní trubky musí mít víc než {0} mm.", fmt(smax + 0.5)));
  const xs = ring.map((p) => p[0]);
  if (Math.max(...xs) >= l / 2 - 0.5 || Math.min(...xs) <= -l / 2 + 0.5) err(tr("Otvor pro odbočku se do hlavní trubky nevejde – délka hlavní trubky musí být víc než {0} mm.", fmt(2 * Math.max(...xs.map(Math.abs)) + 1)));
  const half = Math.asin(Math.min(1, (Math.abs(e) + r) / R));
  if (half > Math.PI / parts - 0.01) err(tr("Při dělení na {0} kusů by se rozřízl otvor pro odbočku – zvolte méně kusů.", parts));
  // hlavní trubka: osa X, šev dole; otvor uprostřed prvního kusu
  const n = Math.ceil(N / parts / 24) * 24;
  const din = o.inner - o.neutral;
  const main = Array.from({ length: parts }, (_, k): Piece => {
    const f0 = (TAU * (k - 0.5)) / parts;
    const f = Array.from({ length: n + 1 }, (_, i) => f0 + (TAU * i) / n / parts);
    return {
      name: parts > 1 ? tr("{0} – kus {1} z {2}", tr("Hlavní trubka"), k + 1, parts) : tr("Hlavní trubka"),
      count: 1,
      strip: f.map((q) => ({ a: [l / 2, R * Math.sin(q), R * Math.cos(q)], b: [-l / 2, R * Math.sin(q), R * Math.cos(q)] })),
      flat: f.map((q) => ({ a: [R * (q - f0), 0], b: [R * (q - f0), l] })),
      sides: { a: "rim", b: "rim", start: "seam", end: "seam" },
      holes: k ? [] : [{ p3: ring, p2: ring.map((p): Vec2 => [R * (Math.atan2(p[1], p[2]) - f0), l / 2 - p[0]]) }],
      exact: true,
      dev: 0,
      inst: [0],
      kind: "cyl",
      info: [tr("zakružit na vnitřní poloměr {0} mm", fmt(R + din))],
    };
  });
  let sf = 0;
  for (let i = 0; i < N; i++) if (G.s((TAU * i) / N) > G.s(sf) + 1e-9) sf = (TAU * i) / N;
  return [...main, ...tube(c, tr("Odbočka"), r, seamAng(c, sf), G.s, () => h, G.xf, ["joint", "rim"])];
}

/** noha kalhot: plášť výstředného kužele uříznutý rovinou souměrnosti x = 0 */
export function legStrip(T: Trans, c: Clean, d: number, seam: number | null, parts: number) {
  const s = transitionStrip(T, c, d, seam, parts, [Math.PI / 2, -Math.PI / 2]);
  return { cuts: s.cuts, strip: s.strip.map((r): Ruling => (r.a[0] >= 0 ? r : { a: v3.lerp(r.a, r.b, -r.a[0] / (r.b[0] - r.a[0])), b: r.b })) };
}

/** rozměry → díly s rozvinem */
export function buildShape(c: Clean): Built {
  const o = offsets(c);
  const p = c.p;
  const exact = (pieces: Piece[], notes: string[] = []): Built => ({ pieces, exact: true, dev: 0, notes });
  switch (c.shape) {
    case "valec": {
      const r = p.d / 2 + o.neutral;
      needWall(p.d / 2 + o.inner);
      const t1 = Math.tan(rad(p.cut));
      const t0 = Math.tan(rad(p.cut2));
      const ro = p.d / 2 + o.outer;
      if (p.h - ro * Math.abs(t1 - t0) <= 0) err(tr("Šikmé řezy se protnou – na nejkratší straně by nezbyl žádný plech. Zvětšete výšku nebo zmenšete úhel."));
      const auto = t1 - t0 > 0 ? Math.PI : 0; // nejkratší strana
      return exact(tube(c, tr("Plášť"), r, seamAng(c, auto), (f) => r * Math.cos(f) * t0, (f) => p.h + r * Math.cos(f) * t1, (q) => q, ["rim", "rim"]));
    }
    case "kuzel": {
      if (p.d1 === 0 && p.d2 === 0) err(tr("Průměr nesmí být nulový dole i nahoře."));
      for (const d of [p.d1, p.d2]) if (d > 0) needWall(d / 2 + o.inner);
      return exact(bands(c, offsetLine([[p.d1 / 2, 0], [p.d2 / 2, p.h]], o.neutral), () => tr("Plášť")));
    }
    case "trychtyr": {
      if (p.d2 >= p.d1) err(tr("Hrdlo trychtýře musí být užší než velký průměr."));
      needWall(p.d2 / 2 + o.inner);
      return exact(bands(c, offsetLine([[p.d2 / 2, 0], [p.d2 / 2, p.h2], [p.d1 / 2, p.h2 + p.h]], o.neutral), (i) => (i ? tr("Kužel") : tr("Hrdlo"))));
    }
    case "koule":
    case "vaza":
      return round(c);
    case "vystredny":
    case "ctverec":
    case "prechod": {
      const T = transOf(c);
      checkTrans(T);
      const s = transitionStrip(T, c, p.k * p.t, c.c.seamPos === "angle" ? rad(p.seamAngle) : null, p.parts);
      return exact(stripPieces(c, tr("Plášť"), s.strip, s.cuts, ["rim", "rim"]));
    }
    case "koleno":
      return exact(elbow(c));
    case "odbocka":
      return exact(branch(c));
    case "kalhoty": {
      if (p.a <= p.d2 + 2 * o.outer) err(tr("Výstupy kalhotového kusu se překrývají – rozteč os musí být větší než jejich průměr ({0} mm).", fmt(p.d2)));
      const T = transOf(c);
      const s = legStrip(T, c, p.k * p.t, c.c.seamPos === "angle" ? rad(p.seamAngle) : Math.PI, p.parts);
      return exact(stripPieces(c, tr("Noha"), s.strip, s.cuts, ["joint", "rim"], { count: 2, inst: [0, Math.PI] }), [tr("Obě nohy jsou stejné; spojují se podél čáry v rovině souměrnosti.")]);
    }
  }
}
export { polyArea };
