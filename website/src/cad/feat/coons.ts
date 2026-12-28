/**
 * Coonsova plocha s PŘESNÝMI hranicemi (vlna 24 kolo 4, x3a – TXT-01 setback, PL-020 výplň G0).
 *
 * Proč: BRepOffsetAPI_MakeFilling vrací plochu, která okrajové křivky jen aproximuje (mezera 1e-5…6e-4 mm). Model to
 * unese tolerancí hran, ale STEP tolerance nenese – po zpětném načtení je soubor přesnou kontrolou neplatný. Tady se
 * plocha staví jako B-splajn, jehož hranice (izočáry u = 0, 1, v = 0, 1) JSOU zadané křivky (stejná racionální funkce
 * v homogenních souřadnicích, jen lineárně přeparametrizovaná) – hrany pak leží na ploše přesně.
 *
 * Postup:
 *  - okrajové křivky (úsečka, kružnice / elipsa jako racionální kvadratický Bézier, Bézier, B-splajn s koncovými vahami 1)
 *    se seřadí do smyčky; K < 4 → nejdelší se rozpůlí, K > 4 → sousední se spojí do čtyř stran (vybere se rozdělení
 *    s nejpravidelnější parametrizací). Spoj dvou křivek uvnitř strany (lom) má nulovou rychlost z obou stran
 *    (přeparametrizace polynomem φ, φ'(lom) = 0) – strana je pak parametricky C1 a plocha nemá podél izočáry lomu zlom;
 *  - každá strana se přesně vyjádří v B-splajnovém prostoru (stupeň ≥ stupni dílů, uzly ve zlomech) interpolací
 *    v Grevillových bodech (funkce v prostoru leží → interpolace je přesná až na zaokrouhlení);
 *  - G0: bilineárně míchaná Coonsova plocha (Booleův součet), G1: bikubicky (Hermitovsky) míchaná – příčné tečny podél
 *    hranic leží v tečné rovině sousední plochy (lineární přechod mezi tečnami v rozích), proložené B-splajnem se
 *    stejnými rohovými hodnotami a zkruty; poloha hranic na příčných tečnách nezávisí;
 *  - póly = součet tenzorových součinů (vše v homogenních souřadnicích – racionální hranice zůstanou racionální);
 *    okrajové řady pólů se nakonec přepíšou přesnými koeficienty stran.
 * Výsledek je Geom_BSplineSurface; plocha (r.Face) má přirozené hranice = izočáry, šije se s okolím.
 */
import * as r from "replicad";
import type { Vec3 } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

type OC = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const oc = (): OC => r.getOC() as OC;

export type H4 = [number, number, number, number];

/** Okrajová křivka na [0, 1] v homogenních souřadnicích (x·w, y·w, z·w, w); mezi `breaks` je polynomem stupně `deg`. */
export type Piece = {
  deg: number;
  breaks: number[];
  at: (t: number) => H4;
  /** normála sousední plochy v bodě hrany (G1); null = jen poloha */
  nrm?: ((p: Vec3) => Vec3 | null) | null;
  /** normála podle parametru (vnitřní izočáry) – má přednost před `nrm` */
  nrmT?: (t: number) => Vec3 | null;
};

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3): Vec3 => {
  const l = len(a);
  return l > 1e-300 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
};
const h4add = (a: H4, b: H4, k = 1): H4 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2], a[3] + k * b[3]];
const h4mul = (a: H4, k: number): H4 => [a[0] * k, a[1] * k, a[2] * k, a[3] * k];
const eu = (h: H4): Vec3 => [h[0] / h[3], h[1] / h[3], h[2] / h[3]];
const hom = (p: Vec3, w = 1): H4 => [p[0] * w, p[1] * w, p[2] * w, w];

// ───────────────────────── okrajové křivky ─────────────────────────

/** Racionální Bézier z pólů a vah (de Casteljau v homogenních souřadnicích). */
export function bezierPiece(poles: Vec3[], weights?: number[], nrm?: Piece["nrm"]): Piece {
  const P = poles.map((p, i) => hom(p, weights?.[i] ?? 1));
  return {
    deg: P.length - 1,
    breaks: [],
    nrm,
    at: (t) => {
      const q = P.map((x) => [...x] as H4);
      for (let k = 1; k < q.length; k++) for (let i = 0; i < q.length - k; i++) q[i] = h4add(h4mul(q[i], 1 - t), q[i + 1], t);
      return q[0];
    },
  };
}

/** Kruhový / eliptický oblouk středu c, osami ex·a a ey·b mezi úhly f0 → f1 (po ≤ 90° racionální kvadratické Béziery). */
function conicArcPiece(c: Vec3, ex: Vec3, ey: Vec3, a: number, b: number, f0: number, f1: number, nrm?: Piece["nrm"]): Piece {
  const k = Math.max(1, Math.ceil(Math.abs(f1 - f0) / (Math.PI / 2) - 1e-9));
  const pt = (f: number) => add(c, add(mul(ex, a * Math.cos(f)), mul(ey, b * Math.sin(f))));
  const segs: Piece[] = [];
  for (let i = 0; i < k; i++) {
    const g0 = f0 + ((f1 - f0) * i) / k;
    const g1 = f0 + ((f1 - f0) * (i + 1)) / k;
    const h = (g1 - g0) / 2;
    const m = (g0 + g1) / 2;
    const w = Math.cos(h);
    const X = add(c, mul(add(mul(ex, a * Math.cos(m)), mul(ey, b * Math.sin(m))), 1 / w));
    segs.push(bezierPiece([pt(g0), X, pt(g1)], [1, w, 1]));
  }
  if (k === 1) return { ...segs[0], nrm };
  return {
    deg: 2,
    breaks: segs.slice(1).map((_, i) => (i + 1) / k),
    nrm,
    at: (t) => {
      const i = Math.min(k - 1, Math.max(0, Math.floor(t * k)));
      return segs[i].at(t * k - i);
    },
  };
}

/** de Boor v homogenních souřadnicích (póly už vynásobené vahou). */
function deBoor(p: number, U: number[], Pw: H4[], x: number): H4 {
  const n = Pw.length;
  let k = p;
  while (k < n - 1 && x >= U[k + 1]) k++;
  const d = Array.from({ length: p + 1 }, (_, j) => [...Pw[k - p + j]] as H4);
  for (let rr = 1; rr <= p; rr++)
    for (let j = p; j >= rr; j--) {
      const i = k - p + j;
      const den = U[i + p - rr + 1] - U[i];
      const al = den > 0 ? (x - U[i]) / den : 0;
      d[j] = h4add(h4mul(d[j - 1], 1 - al), d[j], al);
    }
  return d[p];
}

const vec = (g: { X(): number; Y(): number; Z(): number }): Vec3 => [g.X(), g.Y(), g.Z()];

/**
 * Okrajová křivka z hrany: úsečka, kružnice, elipsa, Bézier, B-splajn (racionální jen se stejnou vahou na obou koncích).
 * null = jiný typ (volající použije původní postup).
 */
export function edgePiece(edge: r.Edge, nrm?: Piece["nrm"]): Piece | null {
  const o = oc();
  const ad = new o.BRepAdaptor_Curve(edge.wrapped);
  try {
    const f = ad.FirstParameter();
    const l = ad.LastParameter();
    const T = o.GeomAbs_CurveType;
    const t = ad.GetType();
    const P0 = vec(ad.Value(f));
    const P1 = vec(ad.Value(l));
    let pc: Piece | null = null;
    if (t === T.GeomAbs_Line) pc = bezierPiece([P0, P1], undefined, nrm);
    else if (t === T.GeomAbs_Circle || t === T.GeomAbs_Ellipse) {
      const cc = t === T.GeomAbs_Circle ? ad.Circle() : ad.Ellipse();
      const pos = cc.Position();
      const ra = t === T.GeomAbs_Circle ? cc.Radius() : cc.MajorRadius();
      const rb = t === T.GeomAbs_Circle ? cc.Radius() : cc.MinorRadius();
      pc = conicArcPiece(vec(pos.Location()), vec(pos.XDirection()), vec(pos.YDirection()), ra, rb, f, l, nrm);
    } else if (t === T.GeomAbs_BSplineCurve || t === T.GeomAbs_BezierCurve) {
      const c = t === T.GeomAbs_BSplineCurve ? ad.BSpline() : ad.Bezier();
      const np = c.NbPoles();
      const Pw: H4[] = [];
      for (let i = 1; i <= np; i++) Pw.push(hom(vec(c.Pole(i)), c.Weight(i)));
      const p = c.Degree();
      let U: number[] = [];
      if (t === T.GeomAbs_BSplineCurve) {
        if (c.IsPeriodic()) return null;
        for (let i = 1; i <= c.NbKnots(); i++) for (let m = 0; m < c.Multiplicity(i); m++) U.push(c.Knot(i));
      } else U = [...Array(p + 1).fill(0), ...Array(p + 1).fill(1)];
      const w0 = deBoor(p, U, Pw, f)[3];
      const w1 = deBoor(p, U, Pw, l)[3];
      if (!(w0 > 0) || Math.abs(w1 / w0 - 1) > 1e-12) return null;
      const breaks = [...new Set(U)].filter((x) => x > f + 1e-12 * (l - f) && x < l - 1e-12 * (l - f)).map((x) => (x - f) / (l - f));
      pc = { deg: p, breaks, nrm, at: (s) => h4mul(deBoor(p, U, Pw, f + (l - f) * s), 1 / w0) };
    }
    if (!pc) return null;
    // kontrola: konce sedí na vrcholech hrany (orientace hrany se řeší až při řazení smyčky)
    const a = eu(pc.at(0));
    const b = eu(pc.at(1));
    if (len(sub(a, P0)) > 1e-9 * (1 + len(P0)) || len(sub(b, P1)) > 1e-9 * (1 + len(P1))) return null;
    return pc;
  } catch (bug0) {
    noteBug(bug0, "coons.edgePiece");
    return null;
  } finally {
    ad.delete();
  }
}

/** Polynomiální křivka s homogenní vahou lineárně wa → wb (tvar beze změny, stupeň +1, jsou-li váhy různé). */
function weighted(pc: Piece, wa: number, wb: number): Piece {
  if (Math.abs(wa - 1) < 1e-15 && Math.abs(wb - 1) < 1e-15) return pc;
  return { ...pc, deg: pc.deg + (Math.abs(wa - wb) < 1e-15 ? 0 : 1), at: (t) => {
    const h = pc.at(t);
    const w = wa + (wb - wa) * t;
    return [(h[0] / h[3]) * w, (h[1] / h[3]) * w, (h[2] / h[3]) * w, w];
  } };
}

/** Obrácená křivka. */
function reversed(pc: Piece): Piece {
  const nt = pc.nrmT;
  return { deg: pc.deg, breaks: pc.breaks.map((b) => 1 - b).reverse(), nrm: pc.nrm, nrmT: nt ? (t) => nt(1 - t) : undefined, at: (t) => pc.at(1 - t) };
}

/** Část křivky [a, b] přeparametrizovaná na [0, 1] (racionální: v normálním tvaru – váhy konců 1). */
function part(pc: Piece, a: number, b: number): Piece {
  const nt = pc.nrmT;
  return normalized({ deg: pc.deg, breaks: pc.breaks.filter((x) => x > a + 1e-12 && x < b - 1e-12).map((x) => (x - a) / (b - a)), nrm: pc.nrm, nrmT: nt ? (t) => nt(a + (b - a) * t) : undefined, at: (t) => pc.at(a + (b - a) * t) });
}

/**
 * Möbiova přeparametrizace racionální křivky na váhy konců 1 (stupeň beze změny): t = ρs / ((1 − s) + ρs),
 * H'(s) = H(t(s)) · ((1 − s) + ρs)^n / w0, ρ = (w0 / w1)^(1/n). Vnitřní izočáry pak mohou být polynomiální.
 */
function normalized(pc: Piece): Piece {
  const w0 = pc.at(0)[3];
  const w1 = pc.at(1)[3];
  if (Math.abs(w0 - 1) < 1e-14 && Math.abs(w1 - 1) < 1e-14) return pc;
  if (!(w0 > 0 && w1 > 0) || pc.deg < 1) return pc;
  const n = pc.deg;
  const rho = (w0 / w1) ** (1 / n);
  const tOf = (s: number) => (rho * s) / (1 - s + rho * s);
  const nt = pc.nrmT;
  return {
    deg: n,
    breaks: pc.breaks.map((t) => t / (rho * (1 - t) + t)),
    nrm: pc.nrm,
    nrmT: nt ? (s) => nt(tOf(s)) : undefined,
    at: (s) => h4mul(pc.at(tOf(s)), (1 - s + rho * s) ** n / w0),
  };
}

const ptOf = (pc: Piece, t: number) => eu(pc.at(t));

function lengthOf(pc: Piece): number {
  let s = 0;
  let q = ptOf(pc, 0);
  for (let i = 1; i <= 32; i++) {
    const x = ptOf(pc, i / 32);
    s += len(sub(x, q));
    q = x;
  }
  return s;
}

/** Jednotková tečna křivky v t (ve směru růstu t), i v koncích (jednostranně). */
function tangentOf(pc: Piece, t: number): Vec3 {
  // diference 2. řádu (i jednostranně v koncích) – derivace rámu z rozdílů tečen musí být přesné
  const h = 1e-4;
  if (t - h < 0) return unit(sub(sub(mul(ptOf(pc, t + h), 4), mul(ptOf(pc, t), 3)), ptOf(pc, t + 2 * h)));
  if (t + h > 1) return unit(sub(add(mul(ptOf(pc, t), 3), ptOf(pc, t - 2 * h)), mul(ptOf(pc, t - h), 4)));
  return unit(sub(ptOf(pc, t + h), ptOf(pc, t - h)));
}

/** Seřadí křivky do uzavřené smyčky (konec i = začátek i + 1); null = netvoří jednu smyčku. */
export function orderLoop(pieces: Piece[], tol: number): Piece[] | null {
  if (!pieces.length) return null;
  const left = pieces.slice(1);
  const out = [pieces[0]];
  while (left.length) {
    const end = ptOf(out[out.length - 1], 1);
    let k = left.findIndex((p) => len(sub(ptOf(p, 0), end)) <= tol);
    let rev = false;
    if (k < 0) {
      k = left.findIndex((p) => len(sub(ptOf(p, 1), end)) <= tol);
      rev = true;
    }
    if (k < 0) {
      if (out.length === 1) {
        // první křivka může být obráceně
        out[0] = reversed(out[0]);
        const e2 = ptOf(out[0], 1);
        if (left.some((p) => len(sub(ptOf(p, 0), e2)) <= tol || len(sub(ptOf(p, 1), e2)) <= tol)) continue;
      }
      return null;
    }
    const [p] = left.splice(k, 1);
    out.push(rev ? reversed(p) : p);
  }
  return len(sub(ptOf(out[out.length - 1], 1), ptOf(out[0], 0))) <= tol ? out : null;
}

// ───────────────────────── B-splajnový prostor ─────────────────────────

type Space = { p: number; U: number[]; n: number; xi: number[] };

/** Prostor stupně p na [0, 1]: zlomy s násobností, každé pole rozdělené na `sub` dílů jednoduchými uzly. */
function makeSpace(p: number, brks: { x: number; m: number }[], subdiv: number): Space {
  const sorted = brks.filter((b) => b.x > 1e-12 && b.x < 1 - 1e-12).sort((a, b) => a.x - b.x);
  const merged: { x: number; m: number }[] = [];
  for (const b of sorted) {
    const last = merged[merged.length - 1];
    if (last && b.x - last.x < 1e-10) last.m = Math.max(last.m, b.m);
    else merged.push({ ...b });
  }
  const U: number[] = Array(p + 1).fill(0);
  const pts = [{ x: 0, m: 0 }, ...merged, { x: 1, m: 0 }];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i].x;
    const b = pts[i + 1].x;
    if (i > 0) for (let m = 0; m < Math.min(p, pts[i].m); m++) U.push(a);
    for (let k = 1; k < subdiv; k++) U.push(a + ((b - a) * k) / subdiv);
  }
  for (let i = 0; i <= p; i++) U.push(1);
  const n = U.length - p - 1;
  const xi = Array.from({ length: n }, (_, i) => {
    let s = 0;
    for (let k = 1; k <= p; k++) s += U[i + k];
    return s / p;
  });
  return { p, U, n, xi };
}

/** Nenulové bázové funkce v x: index prvního a hodnoty (NURBS book A2.2). */
function basis(sp: Space, x: number): { first: number; N: number[] } {
  const { p, U, n } = sp;
  let k = p;
  while (k < n - 1 && x >= U[k + 1]) k++;
  const N = Array(p + 1).fill(0);
  const left = Array(p + 1).fill(0);
  const right = Array(p + 1).fill(0);
  N[0] = 1;
  for (let j = 1; j <= p; j++) {
    left[j] = x - U[k + 1 - j];
    right[j] = U[k + j] - x;
    let saved = 0;
    for (let rr = 0; rr < j; rr++) {
      const tmp = N[rr] / (right[rr + 1] + left[j - rr]);
      N[rr] = saved + right[rr + 1] * tmp;
      saved = left[j - rr] * tmp;
    }
    N[j] = saved;
  }
  return { first: k - p, N };
}

/** Hodnota a 1. derivace funkce s koeficienty c v x. */
function evalSp(sp: Space, c: H4[], x: number): H4 {
  const { first, N } = basis(sp, x);
  let s: H4 = [0, 0, 0, 0];
  for (let j = 0; j < N.length; j++) s = h4add(s, c[first + j], N[j]);
  return s;
}
/** derivace na začátku / konci (svorkový prostor) */
const dStart = (sp: Space, c: H4[]): H4 => h4mul(h4add(c[1], c[0], -1), sp.p / (sp.U[sp.p + 1] - sp.U[1]));
const dEnd = (sp: Space, c: H4[]): H4 => h4mul(h4add(c[sp.n - 1], c[sp.n - 2], -1), sp.p / (sp.U[sp.n + sp.p - 1] - sp.U[sp.n - 1]));

/** Řešení A·X = B (Gauss s částečnou pivotací), B má 4 sloupce. */
function solve(A: number[][], B: H4[]): H4[] | null {
  const n = A.length;
  const M = A.map((row) => [...row]);
  const R = B.map((b) => [...b] as H4);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[piv][c])) piv = i;
    if (Math.abs(M[piv][c]) < 1e-14) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    [R[c], R[piv]] = [R[piv], R[c]];
    for (let i = c + 1; i < n; i++) {
      const f = M[i][c] / M[c][c];
      if (!f) continue;
      for (let j = c; j < n; j++) M[i][j] -= f * M[c][j];
      R[i] = h4add(R[i], R[c], -f);
    }
  }
  for (let c = n - 1; c >= 0; c--) {
    let s = R[c];
    for (let j = c + 1; j < n; j++) s = h4add(s, R[j], -M[c][j]);
    R[c] = h4mul(s, 1 / M[c][c]);
  }
  return R;
}

/** Interpolace funkce v Grevillových bodech (přesná, leží-li funkce v prostoru). */
function interp(sp: Space, f: (x: number) => H4): H4[] | null {
  const A = sp.xi.map((x) => {
    const row = Array(sp.n).fill(0);
    const { first, N } = basis(sp, x);
    N.forEach((v, j) => (row[first + j] = v));
    return row;
  });
  return solve(A, sp.xi.map(f));
}

/** Skalární polynom (Hermitova / lineární báze) v prostoru. */
const scalarIn = (sp: Space, g: (x: number) => number): number[] => (interp(sp, (x) => [g(x), 0, 0, 0]) ?? []).map((c) => c[0]);

/**
 * Proložení funkce nejmenšími čtverci s pevnými koeficienty na koncích (c0, c1 / cn-2, cn-1) a váženými body (lomy).
 */
function fitFixed(sp: Space, f: (x: number) => H4, fixed: Map<number, H4>, heavy: number[]): H4[] | null {
  const free = Array.from({ length: sp.n }, (_, i) => i).filter((i) => !fixed.has(i));
  const col = new Map(free.map((i, k) => [i, k]));
  const m = free.length;
  if (!m) return Array.from({ length: sp.n }, (_, i) => fixed.get(i)!);
  const ATA = Array.from({ length: m }, () => Array(m).fill(0));
  const ATb: H4[] = Array.from({ length: m }, () => [0, 0, 0, 0]);
  const samples: { x: number; w: number }[] = [];
  const S = Math.max(200, sp.n * 12);
  for (let k = 0; k <= S; k++) samples.push({ x: k / S, w: 1 });
  for (const x of heavy) samples.push({ x, w: 1e4 });
  for (const { x, w } of samples) {
    const { first, N } = basis(sp, x);
    let rhs = f(x);
    const idx: number[] = [];
    const val: number[] = [];
    N.forEach((v, j) => {
      const i = first + j;
      const fx = fixed.get(i);
      if (fx) rhs = h4add(rhs, fx, -v);
      else if (v) {
        idx.push(col.get(i)!);
        val.push(v);
      }
    });
    for (let a = 0; a < idx.length; a++) {
      ATb[idx[a]] = h4add(ATb[idx[a]], rhs, w * val[a]);
      for (let b = 0; b < idx.length; b++) ATA[idx[a]][idx[b]] += w * val[a] * val[b];
    }
  }
  for (let i = 0; i < m; i++) ATA[i][i] += 1e-12; // regularizace (pole bez vzorků)
  const sol = solve(ATA, ATb);
  if (!sol) return null;
  return Array.from({ length: sp.n }, (_, i) => fixed.get(i) ?? sol[col.get(i)!]);
}

// ───────────────────────── rozdělení smyčky ─────────────────────────

/** normála sousední plochy v parametru t křivky */
function nrmAt(pc: Piece, t: number): Vec3 | null {
  if (pc.nrmT) return pc.nrmT(t);
  return pc.nrm ? pc.nrm(ptOf(pc, t)) : null;
}

/**
 * Čtyři strany: C0 (v = 0, u roste), C1 (v = 1, u roste), D0 (u = 0, v roste), D1 (u = 1, v roste). C0 a C1 jsou jedna
 * křivka, D0 / D1 jedna nebo víc (vnitřní vrcholy = lomy).
 */
type Grouping = { C0: Piece; C1: Piece; D0: Piece[]; D1: Piece[] };

function groupings(pcs: Piece[]): Grouping[] {
  const n = pcs.length;
  const out: Grouping[] = [];
  for (let i = 0; i < n; i++)
    for (let k = 2; k <= n - 2; k++) {
      const j = (i + k) % n;
      const D1 = Array.from({ length: k - 1 }, (_, q) => pcs[(i + 1 + q) % n]);
      const D0: Piece[] = [];
      for (let q = (i - 1 + n) % n; q !== j; q = (q - 1 + n) % n) D0.push(reversed(pcs[q]));
      if (!D0.length || !D1.length) continue;
      out.push({ C0: pcs[i], C1: reversed(pcs[j]), D0, D1 });
    }
  return out;
}

/** vnitřní zlomy strany z délek dílů */
function propBreaks(ps: Piece[]): number[] {
  const L = ps.map(lengthOf);
  const tot = L.reduce((a, b) => a + b, 0) || 1;
  const out: number[] = [];
  let s = 0;
  for (let i = 0; i < ps.length - 1; i++) {
    s += L[i] / tot;
    out.push(s);
  }
  return out;
}

type Aligned = { beta: number[]; D0: Piece[]; D1: Piece[]; kink0: boolean[]; kink1: boolean[] };

/**
 * Sjednocení zlomů obou stran D: stejný počet dílů → společné zlomy (průměr), jinak sjednocení (díl strany bez lomu
 * v daném místě se tam rozdělí – hladký bod). Výsledek: v každém pásu [β_q, β_q+1] na každé straně právě jeden díl.
 */
function align(D0: Piece[], D1: Piece[]): Aligned {
  const b0 = propBreaks(D0);
  const b1 = propBreaks(D1);
  let beta: number[];
  let own0: number[];
  let own1: number[];
  if (b0.length === b1.length) {
    beta = b0.map((x, i) => (x + b1[i]) / 2);
    own0 = beta;
    own1 = beta;
  } else {
    const all = [...b0.map((x) => ({ x, s: 0 })), ...b1.map((x) => ({ x, s: 1 }))].sort((a, b) => a.x - b.x);
    const merged: { x: number; s: Set<number> }[] = [];
    for (const e of all) {
      const last = merged[merged.length - 1];
      if (last && e.x - last.x < 0.05 && !last.s.has(e.s)) {
        last.x = (last.x + e.x) / 2;
        last.s.add(e.s);
      } else merged.push({ x: e.x, s: new Set([e.s]) });
    }
    beta = merged.map((m) => m.x);
    own0 = merged.filter((m) => m.s.has(0)).map((m) => m.x);
    own1 = merged.filter((m) => m.s.has(1)).map((m) => m.x);
  }
  const cut = (ps: Piece[], own: number[]) => {
    const edges = [0, ...own, 1];
    const B = [0, ...beta, 1];
    const out: Piece[] = [];
    for (let q = 0; q < B.length - 1; q++) {
      const mid = (B[q] + B[q + 1]) / 2;
      const j = Math.max(0, edges.findIndex((_, k) => k < edges.length - 1 && mid >= edges[k] && mid <= edges[k + 1]));
      const lo = (B[q] - edges[j]) / (edges[j + 1] - edges[j]);
      const hi = (B[q + 1] - edges[j]) / (edges[j + 1] - edges[j]);
      out.push(lo <= 1e-12 && hi >= 1 - 1e-12 ? ps[j] : part(ps[j], Math.max(0, lo), Math.min(1, hi)));
    }
    return out;
  };
  const isOwn = (own: number[]) => beta.map((x) => own.some((y) => Math.abs(y - x) < 1e-12));
  return { beta, D0: cut(D0, own0), D1: cut(D1, own1), kink0: isOwn(own0), kink1: isOwn(own1) };
}

/** Bilineární Coons (euklidovsky, hrubě) pro výběr rozdělení: nejmenší |Su × Sv| / průměr, plocha, průměrná normála. */
function proxy(g: Grouping, al: Aligned): { q: number; area: number; nref: Vec3 } {
  const B = [0, ...al.beta, 1];
  const piecewise = (ps: Piece[]) => (v: number) => {
    let q = 0;
    while (q < ps.length - 1 && v > B[q + 1]) q++;
    return ptOf(ps[q], Math.min(1, Math.max(0, (v - B[q]) / (B[q + 1] - B[q]))));
  };
  const C0 = (u: number) => ptOf(g.C0, u);
  const C1 = (u: number) => ptOf(g.C1, u);
  const D0 = piecewise(al.D0);
  const D1 = piecewise(al.D1);
  const c00 = C0(0);
  const c10 = C0(1);
  const c01 = C1(0);
  const c11 = C1(1);
  const S = (u: number, v: number): Vec3 =>
    sub(
      add(add(mul(C0(u), 1 - v), mul(C1(u), v)), add(mul(D0(v), 1 - u), mul(D1(v), u))),
      add(add(mul(c00, (1 - u) * (1 - v)), mul(c10, u * (1 - v))), add(mul(c01, (1 - u) * v), mul(c11, u * v))),
    );
  const h = 1e-4;
  const J: Vec3[] = [];
  const N = 12;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const u = (i + 0.5) / N;
      const v = (j + 0.5) / N;
      J.push(mul(cross(sub(S(u + h, v), S(u - h, v)), sub(S(u, v + h), S(u, v - h))), 1 / (4 * h * h)));
    }
  const nref = unit(J.reduce((a, b) => add(a, b), [0, 0, 0] as Vec3));
  const area = J.reduce((a, b) => a + len(b), 0) / (N * N);
  let q = Infinity;
  for (const j of J) q = Math.min(q, dot(j, nref) / (area || 1));
  return { q, area, nref };
}

// ───────────────────────── Coonsova plocha ─────────────────────────

export type CoonsResult = {
  /** Geom_BSplineSurface */
  surf: OC;
  /** největší úhel normál plochy a sousedních ploch podél hranic (rad), jen G1 */
  g1: number;
  /** největší zlom plochy podél vnitřních izočar lomů (rad) */
  crease: number;
  udeg: number;
  vdeg: number;
  nu: number;
  nv: number;
  /** vnitřní izočáry (lomy stran) */
  lines: number;
};

const LINEAR = [(t: number) => 1 - t, (t: number) => t];
const HERMITE = [(t: number) => 2 * t ** 3 - 3 * t ** 2 + 1, (t: number) => -2 * t ** 3 + 3 * t ** 2, (t: number) => t ** 3 - 2 * t ** 2 + t, (t: number) => t ** 3 - t ** 2];

const spaceOf = (ps: Piece[], p: number, subdiv: number) => makeSpace(p, ps.flatMap((pc) => pc.breaks.map((x) => ({ x, m: p }))), subdiv);

/**
 * Coonsova plocha nad uzavřenou smyčkou křivek (seřazených, konec i = začátek i + 1). `g1` = Hermitovo míchání
 * s příčnými tečnami v tečných rovinách sousedních ploch (křivky musí mít `nrm`), jinak bilineární (G0).
 * Lomy uvnitř strany D se spojí vnitřní izočárou (G1: kubická křivka, tečná rovina podél ní společná oběma pásům);
 * plocha je jeden B-splajn (v izočáře C0 uzel, geometricky G1). null = nejde (např. nekladné váhy, přehyb).
 */
export function coonsSurface(loop: Piece[], g1: boolean): CoonsResult | null {
  let pcs = loop.slice();
  // K < 4: nejdelší křivka se rozpůlí (nový roh leží na hladké křivce)
  while (pcs.length < 4) {
    const L = pcs.map(lengthOf);
    const k = L.indexOf(Math.max(...L));
    const pc = pcs[k];
    pcs.splice(k, 1, part(pc, 0, 0.5), part(pc, 0.5, 1));
  }
  // počátek souřadnic do těžiště smyčky (menší zaokrouhlení v homogenních výpočtech)
  const ctr = mul(
    pcs.reduce((a, pc) => add(a, ptOf(pc, 0)), [0, 0, 0] as Vec3),
    1 / pcs.length,
  );
  pcs = pcs.map((pc) => ({
    ...pc,
    at: (t: number): H4 => {
      const h = pc.at(t);
      return [h[0] - ctr[0] * h[3], h[1] - ctr[1] * h[3], h[2] - ctr[2] * h[3], h[3]];
    },
    nrm: pc.nrm ? (p: Vec3) => pc.nrm!(add(p, ctr)) : pc.nrm,
  }));
  // rozdělení: bez přehybu (kvalita parametrizace), z nich nejmenší plocha
  type Cand = { g: Grouping; al: Aligned; q: number; area: number; nref: Vec3 };
  const cands: Cand[] = [];
  for (const g of groupings(pcs)) {
    const al = align(g.D0, g.D1);
    const pr = proxy(g, al);
    cands.push({ g, al, ...pr });
  }
  const qMax = Math.max(...cands.map((c) => c.q));
  if (!(qMax > 0)) return null;
  const ok = cands.filter((c) => c.q >= Math.min(0.05, qMax * 0.5));
  ok.sort((a, b) => a.area - b.area || b.q - a.q);
  const best = ok[0];
  const { g, al, nref } = best;
  const m = al.beta.length;
  const B = [0, ...al.beta, 1];
  // vnitřní izočáry
  const lines: Piece[] = [];
  for (let q = 1; q <= m; q++) {
    const Pa = ptOf(al.D0[q - 1], 1);
    const Pb = ptOf(al.D1[q - 1], 1);
    // homogenní váha konců = váha stran v tomto bodě (rozdělení hladké křivky má váhu ≠ 1) – roh musí sedět i homogenně
    const wa = al.D0[q - 1].at(1)[3];
    const wb = al.D1[q - 1].at(1)[3];
    if (!g1) {
      lines.push(weighted(bezierPiece([Pa, Pb]), wa, wb));
      continue;
    }
    const L = len(sub(Pb, Pa));
    const dirAt = (prev: Piece, next: Piece, kink: boolean, P: Vec3, toward: Vec3): { dir: Vec3; n: Vec3 } | null => {
      let n0 = nrmAt(prev, 1);
      let n1 = nrmAt(next, 0);
      if (!n0 || !n1) return null;
      n0 = unit(n0);
      n1 = unit(n1);
      if (dot(n0, nref) < 0) n0 = mul(n0, -1);
      if (dot(n1, nref) < 0) n1 = mul(n1, -1);
      const n = unit(add(n0, n1));
      const back = mul(tangentOf(prev, 1), -1);
      const fwd = tangentOf(next, 0);
      const ref = sub(toward, P);
      let dir: Vec3;
      const bis = add(back, fwd);
      if (kink && len(bis) > 1e-3) dir = unit(bis);
      else dir = unit(cross(n, fwd));
      // do tečné roviny a směrem k protější straně
      dir = unit(sub(dir, mul(n, dot(dir, n))));
      if (dot(dir, ref) < 0) dir = mul(dir, -1);
      return { dir, n };
    };
    const a = dirAt(al.D0[q - 1], al.D0[q], al.kink0[q - 1], Pa, Pb);
    const b = dirAt(al.D1[q - 1], al.D1[q], al.kink1[q - 1], Pb, Pa);
    if (!a || !b) return null;
    // pole normál podél izočáry: Hermitovsky s derivacemi z tvarového operátoru sousedů v koncích – zkruty rohů pásů
    // jsou pak v normálové složce slučitelné (jinak se příčná tečna u rohu odkloní z tečné roviny)
    const sa = shapeOp(al.D0[q - 1], al.D0[q], al.kink0[q - 1], Pa, a.n, nref);
    const sb = shapeOp(al.D1[q - 1], al.D1[q], al.kink1[q - 1], Pb, b.n, nref);
    const d0 = mul(a.dir, L);
    const d1 = mul(b.dir, -L);
    const ma = sa ? sa(d0) : ([0, 0, 0] as Vec3);
    const mb = sb ? sb(d1) : ([0, 0, 0] as Vec3);
    // izočára 4. stupně: v koncích tečna a normálová křivost (Meusnier: n·Γ'' = −n'·Γ') podle tvarového operátoru;
    // prostřední pól Q2 = výchozí + x·n_a + y·n_b (dvě podmínky, nejmenší změna)
    const Q1 = add(Pa, mul(d0, 1 / 4));
    const Q3 = sub(Pb, mul(d1, 1 / 4));
    let Q2 = mul(add(Q1, Q3), 0.5);
    {
      // n·Γ''(0) = 12 n_a·(Q2 − 2Q1 + Pa) = −m_a·d0 ;  n·Γ''(1) = 12 n_b·(Pb − 2Q3 + Q2) = −m_b·d1
      const ra = -dot(ma, d0) / 12 - dot(a.n, add(sub(Q2, mul(Q1, 2)), Pa));
      const rb = -dot(mb, d1) / 12 - dot(b.n, add(sub(Pb, mul(Q3, 2)), Q2));
      const g11 = 1;
      const g12 = dot(a.n, b.n);
      const g22 = 1;
      const det = g11 * g22 - g12 * g12;
      let x: number;
      let y: number;
      if (det > 1e-6) {
        x = (ra * g22 - rb * g12) / det;
        y = (rb * g11 - ra * g12) / det;
      } else {
        // téměř rovnoběžné normály: jedna společná posunutí (průměr požadavků)
        x = (ra + rb) / 2;
        y = 0;
      }
      Q2 = add(Q2, add(mul(a.n, x), mul(b.n, y)));
    }
    const ln = weighted(bezierPiece([Pa, Q1, Q2, Q3, Pb]), wa, wb);
    ln.nrmT = (t: number) => unit(add(add(mul(a.n, HERMITE[0](t)), mul(b.n, HERMITE[1](t))), add(mul(ma, HERMITE[2](t)), mul(mb, HERMITE[3](t)))));
    lines.push(ln);
  }
  const minDeg = g1 ? 3 : 1;
  const uSides = [g.C0, g.C1, ...lines];
  const pu = Math.max(minDeg, ...uSides.map((p) => p.deg));
  const pv = Math.max(minDeg, ...al.D0.map((p) => p.deg), ...al.D1.map((p) => p.deg));
  // G1: příčné tečny se prokládají; podél vnitřních izočar (pole normál z Hermitovy interpolace) jemněji – zlom napříč
  // izočárou je chyba proložení na obou stranách
  const SU = spaceOf(uSides, pu, g1 ? (m ? 8 : 4) : 1);
  const quads: { P: H4[][]; SV: Space }[] = [];
  for (let q = 0; q <= m; q++) {
    const C0 = q === 0 ? g.C0 : lines[q - 1];
    const C1 = q === m ? g.C1 : lines[q];
    const D0 = al.D0[q];
    const D1 = al.D1[q];
    const SV = spaceOf([D0, D1], pv, g1 ? 4 : 1);
    const P = quadPoles(SU, SV, C0, C1, D0, D1, g1);
    if (!P) return null;
    quads.push({ P, SV });
  }
  // sloučení pásů do jedné plochy: uzly pásů v [β_q, β_q+1], v hranici pásu násobnost pv (C0)
  const U: number[] = Array(pv + 1).fill(0);
  const rows: H4[][] = []; // rows[j][i]
  for (let q = 0; q <= m; q++) {
    const { SV, P } = quads[q];
    const a0 = B[q];
    const a1 = B[q + 1];
    for (const x of SV.U.slice(pv + 1, SV.U.length - pv - 1)) U.push(a0 + (a1 - a0) * x);
    if (q < m) for (let k = 0; k < pv; k++) U.push(a1);
    for (let j = q === 0 ? 0 : 1; j < SV.n; j++) rows.push(P.map((col) => col[j]));
  }
  for (let k = 0; k <= pv; k++) U.push(1);
  const nvG = U.length - pv - 1;
  if (rows.length !== nvG) return null;
  const SVG: Space = { p: pv, U, n: nvG, xi: [] };
  const Pg: H4[][] = Array.from({ length: SU.n }, (_, i) => rows.map((row) => row[i]));
  const wMax = Math.max(...Pg.flat().map((h) => Math.abs(h[3])));
  if (Pg.flat().some((h) => !(h[3] > 1e-6 * wMax))) return null;
  const surf = makeSurface(Pg, SU, SVG, ctr);
  const err = g1 ? g1Error(Pg, SU, SVG, g, al, B) : { g1: 0, crease: 0 };
  return { surf, g1: err.g1, crease: err.crease, udeg: SU.p, vdeg: SVG.p, nu: SU.n, nv: SVG.n, lines: m };
}

/**
 * Derivace normály plochy v bodě P strany D (dn/ds pro tečný vektor w): v lomu z derivací normál sousedů podél obou
 * dílů (w rozložené do jejich tečen), v hladkém bodě z normál souseda v okolí (projekce na plochu).
 */
function shapeOp(prev: Piece, next: Piece, kink: boolean, P: Vec3, n: Vec3, nref: Vec3): ((w: Vec3) => Vec3) | null {
  const h = 1e-4;
  const orient = (v: Vec3 | null): Vec3 | null => (v ? (dot(v, nref) < 0 ? mul(unit(v), -1) : unit(v)) : null);
  /** dn/ds podél dílu v jeho konci (t = 1 pro prev, 0 pro next), s = oblouková délka ve směru rostoucího parametru */
  const along = (pc: Piece, t: number): Vec3 | null => {
    const t1 = t > 0.5 ? 1 - h : h;
    const n0 = orient(nrmAt(pc, t));
    const n1 = orient(nrmAt(pc, t1));
    if (!n0 || !n1) return null;
    const ds = len(sub(ptOf(pc, t1), ptOf(pc, t))) * Math.sign(t1 - t);
    return mul(sub(n1, n0), 1 / ds);
  };
  const tp = tangentOf(prev, 1);
  const tn = tangentOf(next, 0);
  const proj = (v: Vec3) => sub(v, mul(n, dot(v, n)));
  if (kink && len(cross(tp, tn)) > 1e-3) {
    const dp = along(prev, 1);
    const dn = along(next, 0);
    if (!dp || !dn) return null;
    // w = α tp + β tn (v tečné rovině, nejmenší čtverce 2×2)
    const a11 = dot(tp, tp);
    const a12 = dot(tp, tn);
    const a22 = dot(tn, tn);
    const det = a11 * a22 - a12 * a12;
    return (w: Vec3) => {
      const b1 = dot(w, tp);
      const b2 = dot(w, tn);
      const al = (a22 * b1 - a12 * b2) / det;
      const be = (a11 * b2 - a12 * b1) / det;
      return proj(add(mul(dp, al), mul(dn, be)));
    };
  }
  const fn = prev.nrm ?? next.nrm;
  if (fn) {
    const hh = 1e-3;
    return (w: Vec3) => {
      const L = len(w);
      if (L < 1e-15) return [0, 0, 0];
      const e = mul(w, 1 / L);
      const n1 = orient(fn(add(P, mul(e, hh))));
      const n0 = orient(fn(sub(P, mul(e, hh))));
      if (!n1 || !n0) return [0, 0, 0];
      return proj(mul(sub(n1, n0), L / (2 * hh)));
    };
  }
  const d = along(prev, 1);
  if (!d) return null;
  // jen derivace podél křivky: složka napříč symetricky, normálová křivost napříč 0
  return (w: Vec3) => {
    const b1 = dot(w, tp);
    const ep = unit(cross(n, tp));
    const b2 = dot(w, ep);
    return proj(add(mul(d, b1), mul(tp, b2 * dot(d, ep))));
  };
}

/** Póly jednoho pásu (Booleův součet), okraje přesně = koeficienty stran. */
function quadPoles(SU: Space, SV: Space, C0p: Piece, C1p: Piece, D0p: Piece, D1p: Piece, g1: boolean): H4[][] | null {
  const C0 = interp(SU, (u) => C0p.at(u));
  const C1 = interp(SU, (u) => C1p.at(u));
  const D0 = interp(SV, (v) => D0p.at(v));
  const D1 = interp(SV, (v) => D1p.at(v));
  if (!C0 || !C1 || !D0 || !D1) return null;
  const blend = g1 ? HERMITE : LINEAR;
  const hu = blend.map((f) => scalarIn(SU, f));
  const hv = blend.map((f) => scalarIn(SV, f));
  let Fv: H4[][] = [C0, C1];
  let Fu: H4[][] = [D0, D1];
  if (g1) {
    const tg = crossTangents(SU, SV, C0p, C1p, D0p, D1p, C0, C1, D0, D1);
    if (!tg) return null;
    Fv = [C0, C1, tg.T0, tg.T1];
    Fu = [D0, D1, tg.E0, tg.E1];
  }
  // rohová data P_u P_v: M[k][l] = (hodnota / derivace podle u v u = 0, 1) funkce Fv[l]
  const M: H4[][] = blend.map((_, k) => Fv.map((c) => (k === 0 ? c[0] : k === 1 ? c[SU.n - 1] : k === 2 ? dStart(SU, c) : dEnd(SU, c))));
  const P: H4[][] = Array.from({ length: SU.n }, () => Array.from({ length: SV.n }, () => [0, 0, 0, 0] as H4));
  for (let i = 0; i < SU.n; i++)
    for (let j = 0; j < SV.n; j++) {
      let s: H4 = [0, 0, 0, 0];
      for (let l = 0; l < Fv.length; l++) s = h4add(s, Fv[l][i], hv[l][j]);
      for (let k = 0; k < Fu.length; k++) s = h4add(s, Fu[k][j], hu[k][i]);
      for (let k = 0; k < M.length; k++) for (let l = 0; l < Fv.length; l++) s = h4add(s, M[k][l], -hu[k][i] * hv[l][j]);
      P[i][j] = s;
    }
  for (let i = 0; i < SU.n; i++) {
    P[i][0] = C0[i];
    P[i][SV.n - 1] = C1[i];
  }
  for (let j = 0; j < SV.n; j++) {
    P[0][j] = D0[j];
    P[SU.n - 1][j] = D1[j];
  }
  return P;
}

/**
 * Příčné tečny (G1): T0, T1 podél C0 (v = 0), C1 (v = 1) ve směru v; E0, E1 podél D0 (u = 0), D1 (u = 1) ve směru u.
 * Rohy: tečna = derivace sousední strany (přesně, homogenně), zkruty společné oběma směrům. Uvnitř: vektor a·d + b·τ + c·n
 * v rámu hranice (n = normála sousední plochy / pole normál vnitřní izočáry, d = n × τ), a, b, c lineárně mezi rohy.
 */
function crossTangents(SU: Space, SV: Space, C0p: Piece, C1p: Piece, D0p: Piece, D1p: Piece, C0: H4[], C1: H4[], D0: H4[], D1: H4[]) {
  const dC0 = [dStart(SU, C0), dEnd(SU, C0)];
  const dC1 = [dStart(SU, C1), dEnd(SU, C1)];
  const dD0 = [dStart(SV, D0), dEnd(SV, D0)];
  const dD1 = [dStart(SV, D1), dEnd(SV, D1)];
  const raw = [crossTarget(C0p, dD0[0], dD1[0]), crossTarget(C1p, dD0[1], dD1[1]), crossTarget(D0p, dC0[0], dC1[0]), crossTarget(D1p, dC0[1], dC1[1])];
  if (raw.some((f) => !f)) return null;
  const [rT0, rT1, rE0, rE1] = raw as ((x: number) => H4)[];
  const h = 1e-5;
  const dAt = (f: (x: number) => H4, x: number): H4 => (x < 0.5 ? h4mul(h4add(f(h), f(0), -1), 1 / h) : h4mul(h4add(f(1), f(1 - h), -1), 1 / h));
  const tw00 = h4mul(h4add(dAt(rT0, 0), dAt(rE0, 0)), 0.5);
  const tw10 = h4mul(h4add(dAt(rT0, 1), dAt(rE1, 0)), 0.5);
  const tw01 = h4mul(h4add(dAt(rT1, 0), dAt(rE0, 1)), 0.5);
  const tw11 = h4mul(h4add(dAt(rT1, 1), dAt(rE1, 1)), 0.5);
  // cíle se zkruty rohů (tečně slučitelné)
  const tT0 = crossTarget(C0p, dD0[0], dD1[0], tw00, tw10) ?? rT0;
  const tT1 = crossTarget(C1p, dD0[1], dD1[1], tw01, tw11) ?? rT1;
  const tE0 = crossTarget(D0p, dC0[0], dC1[0], tw00, tw01) ?? rE0;
  const tE1 = crossTarget(D1p, dC0[1], dC1[1], tw10, tw11) ?? rE1;
  const fit = (sp: Space, f: (x: number) => H4, v0: H4, v1: H4, w0: H4, w1: H4) => {
    const fixed = new Map<number, H4>();
    fixed.set(0, v0);
    fixed.set(sp.n - 1, v1);
    fixed.set(1, h4add(v0, w0, (sp.U[sp.p + 1] - sp.U[1]) / sp.p));
    fixed.set(sp.n - 2, h4add(v1, w1, -(sp.U[sp.n + sp.p - 1] - sp.U[sp.n - 1]) / sp.p));
    return fitFixed(sp, f, fixed, []);
  };
  const T0 = fit(SU, tT0, dD0[0], dD1[0], tw00, tw10);
  const T1 = fit(SU, tT1, dD0[1], dD1[1], tw01, tw11);
  const E0 = fit(SV, tE0, dC0[0], dC1[0], tw00, tw01);
  const E1 = fit(SV, tE1, dC0[1], dC1[1], tw10, tw11);
  if (!T0 || !T1 || !E0 || !E1) return null;
  return { T0, T1, E0, E1 };
}

/**
 * Cílová homogenní příčná tečna podél křivky: euklidovsky v rámu hranice (d, τ, n) se souřadnicemi mezi rohy, váha ω.
 * Bez zkrutů lineárně; se zkruty (tw0, tw1 = požadovaná derivace homogenní tečny v rozích) Hermitovsky tak, aby
 * tečná a váhová složka derivace v rohu seděla na zkrut (normálová složka zůstává z geometrie – tečna zůstane v tečné rovině).
 */
function crossTarget(pc: Piece, end0: H4, end1: H4, tw0?: H4, tw1?: H4): ((x: number) => H4) | null {
  const P0 = ptOf(pc, 0);
  const P1 = ptOf(pc, 1);
  const w0 = pc.at(0)[3];
  const w1 = pc.at(1)[3];
  // euklidovská derivace v rohu: (X'xyz − P·X'w) / w
  const e0 = mul(sub([end0[0], end0[1], end0[2]], mul(P0, end0[3])), 1 / w0);
  const e1 = mul(sub([end1[0], end1[1], end1[2]], mul(P1, end1[3])), 1 / w1);
  const fr = (t: number) => {
    const tt = tangentOf(pc, t);
    const n0 = nrmAt(pc, t);
    if (!n0) return null;
    const nn = unit(sub(unit(n0), mul(tt, dot(unit(n0), tt))));
    return { t: tt, n: nn, d: unit(cross(nn, tt)) };
  };
  const f0 = fr(0);
  const f1 = fr(1);
  if (!f0 || !f1) return null;
  type Fr = { d: Vec3; t: Vec3; n: Vec3 };
  const dec = (v: Vec3, f: Fr): Vec3 => [dot(v, f.d), dot(v, f.t), dot(v, f.n)];
  const rec = (k: Vec3, f: Fr): Vec3 => add(add(mul(f.d, k[0]), mul(f.t, k[1])), mul(f.n, k[2]));
  const k0 = dec(e0, f0);
  const k1 = dec(e1, f1);
  let m0: Vec3 = sub(k1, k0);
  let m1: Vec3 = sub(k1, k0);
  let o0 = end1[3] - end0[3];
  let o1 = o0;
  const h = 1e-5;
  /** derivace souřadnic v konci x (0 / 1) z požadovaného zkrutu */
  const fromTwist = (x: number, tw: H4, k: Vec3, f: Fr, e: H4): Vec3 | null => {
    const s2 = x < 0.5 ? h : 1 - h;
    const f2 = fr(s2);
    if (!f2) return null;
    const sg = x < 0.5 ? 1 : -1;
    const dfr = (a: Vec3, b: Vec3) => mul(sub(b, a), sg / h);
    const dF: Fr = { d: dfr(f.d, f2.d), t: dfr(f.t, f2.t), n: dfr(f.n, f2.n) };
    const H = pc.at(x);
    const W = H[3];
    const Wd = (pc.at(s2)[3] - W) * (sg / h);
    const P = eu(H);
    const Pd = mul(sub(ptOf(pc, s2), P), sg / h);
    const te = rec(k, f);
    // T' = [W' te + W te' + ω' P + ω P', ω']  →  te' = (τxyz − W' te − τw P − ω P') / W
    const ted = mul(sub(sub(sub([tw[0], tw[1], tw[2]], mul(te, Wd)), mul(P, tw[3])), mul(Pd, e[3])), 1 / W);
    const rest = sub(ted, rec(k, dF));
    return [dot(rest, f.d), dot(rest, f.t), sub(k1, k0)[2]];
  };
  if (tw0 && tw1) {
    const a = fromTwist(0, tw0, k0, f0, end0);
    const b = fromTwist(1, tw1, k1, f1, end1);
    if (a && b) {
      m0 = a;
      m1 = b;
      o0 = tw0[3];
      o1 = tw1[3];
    }
  }
  const herm = (s: number, a: number, b: number, da: number, db: number) => HERMITE[0](s) * a + HERMITE[1](s) * b + HERMITE[2](s) * da + HERMITE[3](s) * db;
  return (s: number): H4 => {
    const f = fr(s)!;
    const k: Vec3 = [0, 1, 2].map((i) => herm(s, k0[i], k1[i], m0[i], m1[i])) as Vec3;
    const te = rec(k, f);
    const H = pc.at(s);
    const W = H[3];
    const om = herm(s, end0[3], end1[3], o0, o1);
    const P = eu(H);
    return [W * te[0] + om * P[0], W * te[1] + om * P[1], W * te[2] + om * P[2], om];
  };
}

const CHECK_T = [...[0.001, 0.003, 0.006, 0.01, 0.02, 0.03, 0.05, 0.07], ...Array.from({ length: 19 }, (_, k) => (k + 1) / 20)].flatMap((t) => (t < 0.5 ? [t, 1 - t] : t === 0.5 ? [t] : []));

/** úhly normál (rad): podél hranic vůči sousedním plochám (g1) a napříč vnitřními izočarami (crease) */
function g1Error(P: H4[][], SU: Space, SV: Space, g: Grouping, al: Aligned, B: number[]): { g1: number; crease: number } {
  const at = (u: number, v: number): Vec3 => {
    const b1 = basis(SU, u);
    const b2 = basis(SV, v);
    let s: H4 = [0, 0, 0, 0];
    b1.N.forEach((x, i) => b2.N.forEach((y, j) => (s = h4add(s, P[b1.first + i][b2.first + j], x * y))));
    return eu(s);
  };
  const h = 1e-6;
  /** normála s jednostrannými diferencemi (sv = +1 nad, −1 pod) */
  const nAt = (u: number, v: number, sv: number): Vec3 => {
    const u0 = Math.max(0, u - h);
    const u1 = Math.min(1, u + h);
    const su = sub(at(u1, v), at(u0, v));
    const v1 = Math.min(1, Math.max(0, v + sv * h));
    const sv_ = mul(sub(at(u, v1), at(u, v)), sv);
    return unit(cross(su, sv_));
  };
  let g1 = 0;
  let crease = 0;
  const ang = (a: Vec3, b: Vec3) => Math.acos(Math.min(1, Math.abs(dot(a, b))));
  const check = (pc: Piece, uv: (t: number) => [number, number], sv: number) => {
    for (const t of CHECK_T) {
      const [u, v] = uv(t);
      const nb = nrmAt(pc, t);
      const n = nAt(u, v, sv);
      if (!nb || len(n) < 0.5) continue;
      g1 = Math.max(g1, ang(n, unit(nb)));
    }
  };
  check(g.C0, (t) => [t, 0], 1);
  check(g.C1, (t) => [t, 1], -1);
  al.D0.forEach((pc, q) => check(pc, (t) => [0, B[q] + (B[q + 1] - B[q]) * t], q === al.D0.length - 1 ? -1 : 1));
  al.D1.forEach((pc, q) => check(pc, (t) => [1, B[q] + (B[q + 1] - B[q]) * t], q === al.D1.length - 1 ? -1 : 1));
  for (const b of al.beta)
    for (const u of CHECK_T) crease = Math.max(crease, ang(nAt(u, b, -1), nAt(u, b, 1)));
  return { g1, crease };
}

function makeSurface(P: H4[][], SU: Space, SV: Space, ctr: Vec3): OC {
  const o = oc();
  const nu = SU.n;
  const nv = SV.n;
  const poles = new o.NCollection_Array2_gp_Pnt(1, nu, 1, nv);
  const wts = new o.NCollection_Array2_double(1, nu, 1, nv);
  const flat = (sp: Space) => {
    const ks: number[] = [];
    const ms: number[] = [];
    for (const x of sp.U) {
      if (ks.length && Math.abs(x - ks[ks.length - 1]) < 1e-15) ms[ms.length - 1]++;
      else {
        ks.push(x);
        ms.push(1);
      }
    }
    return { ks, ms };
  };
  const arr = (xs: number[], int = false) => {
    const a = int ? new o.NCollection_Array1_int(1, xs.length) : new o.NCollection_Array1_double(1, xs.length);
    xs.forEach((x, i) => a.SetValue(i + 1, x));
    return a;
  };
  const fu = flat(SU);
  const fv = flat(SV);
  const [UK, VK, UM, VM] = [arr(fu.ks), arr(fv.ks), arr(fu.ms, true), arr(fv.ms, true)];
  try {
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const h = P[i][j];
        const g = new o.gp_Pnt(h[0] / h[3] + ctr[0], h[1] / h[3] + ctr[1], h[2] / h[3] + ctr[2]);
        poles.SetValue(i + 1, j + 1, g);
        g.delete();
        wts.SetValue(i + 1, j + 1, h[3]);
      }
    return new o.Geom_BSplineSurface(poles, wts, UK, VK, UM, VM, SU.p, SV.p, false, false);
  } finally {
    [poles, wts, UK, VK, UM, VM].forEach((x) => x.delete());
  }
}

/** Plocha (přirozené hranice = izočáry) z Coonsovy plochy. */
export function coonsFace(res: CoonsResult): r.Face {
  const o = oc();
  const mk = new o.BRepBuilderAPI_MakeFace(res.surf, 1e-9);
  try {
    if (!mk.IsDone()) throw new Error("face");
    return new r.Face(mk.Face());
  } finally {
    mk.delete();
  }
}

/** Vzdálenost bodu od Coonsovy plochy přes OCCT (kontrola v testech). */
export function evalSurface(res: CoonsResult, u: number, v: number): Vec3 {
  const g = res.surf.Value(u, v);
  const p: Vec3 = [g.X(), g.Y(), g.Z()];
  g.delete?.();
  return p;
}

// re-export pro testy
export const _internal = { makeSpace, interp, evalSp, basis };
