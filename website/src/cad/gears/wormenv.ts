/**
 * Šnekové kolo jako obálka šneku (vlna 24, kolo 4, PAIR-08). Dřív se boky kola stavěly jako evolventní šroubová plocha
 * (šikmé kolo se sklonem γ) – přesná jen ve střední rovině; mimo ni se od obálky šneku liší o desetiny mm a soukolí m2 q8
 * z₁ 4 / z₂ 28 mělo ve jmenovité poloze i během záběru průnik 0,16–0,26 mm³.
 *
 * Teď se kolo „odvaluje“ stejně jako při výrobě odvalovací frézou: fréza = šnek ZA (přímkový osový profil, úhel αₓ) s hlavou
 * prodlouženou o hlavovou vůli (dno zubové mezery kola na d_f2) a se závitem zesíleným o boční vůli kola. V každé rovině
 * řezu kola z = b/2 + w (kolmé na osu kola) je řez šneku pevná křivka, která se při otáčení šneku jen posouvá podél osy šneku
 * (šroubová plocha je vůči šroubovému pohybu invariantní): Y = ±(pₓ/2 − h(ρ)) + s·p_z/(2π)·asin(w/ρ), X = a − √(ρ² − w²),
 * h(ρ) = poloviční osová tloušťka závitu na poloměru ρ. Kolo se točí tak, že se jeho roztečná kružnice r₂ = m·z₂/2 odvaluje
 * po přímce X = r₂ (posun t ↔ natočení t/r₂). Bok zubu na poloměru R = nejmenší (pro druhý bok největší) úhel, kam bok
 * závitu v některé poloze sáhne – přesné maximum přes celý bok i hranu hlavy frézy (přechodová křivka, podřezání).
 *
 * Řezy: v hrdle (|w| < w_c) je vnější obrys kola kružnice toroidu hrdla a − √(r_k² − w²), dál válec d_e2/2 (s nepatrným
 * sklonem `TIP_TAPER` kvůli skrývání hran ve výkresu) – každá řada leží celá na skutečné ploše, toroid se tedy neodebírá
 * booleovskou operací. Kde šnek kola nedosáhne (|w| ≥ w_free), zůstane profil posledního řezu (šnek se ho nedotkne). Pás
 * záplat = řezy mezi lomy obrysu (válec | hrdlo | válec); v řadě čtyři úseky (hlava, bok, dno, bok) = čtyři plochy na zub.
 */
import { tr } from "../i18n";
import { nf } from "./common";
import { DEG, TAU } from "./num";
import type { PatchGridData, PatchGroup, Vec2 } from "./types";
import type { WormWheelC, WormWheelIn } from "./wormwheel";

export type WormEnv = {
  a: number;
  /** roztečný poloměr kola – odvaluje se po přímce X = r₂ */
  r2: number;
  rk: number;
  /** poloměr vnějšího válce d_e2/2 */
  Rtip: number;
  b: number;
  px: number;
  /** p_z/(2π) – posuv závitu na radián */
  lead: number;
  /** smysl stoupání: pravý +1, levý −1 (stejně jako zkroucení τ šikmého přiblížení) */
  s: number;
  rhoM: number;
  tanA: number;
  /** poloviční osová tloušťka závitu frézy na středním válci (pₓ/2 + ztenčení zubu kola za vůli)/2 */
  half0: number;
  /** poloměr hlavy frézy = a − d_f2/2 */
  rhoHi: number;
  /** okraj hrdla: |w| < w_c → vnější obrys na toroidu */
  wC: number;
  /** nejvzdálenější řez, kde šnek kola dosáhne (dál se profil nemění) */
  wLim: number;
  z: number;
  m: number;
};

export function wormEnv(i: WormWheelIn, c: WormWheelC): WormEnv {
  const m = i.m;
  const px = Math.PI * m;
  const an = Math.atan(Math.tan(i.alpha * DEG) * Math.cos(c.gamma));
  // normálná vůle → obvodová (osová) na roztečné kružnici kola: j_x = j_n / (cos α_n · cos γ)
  const jx = i.jn / (Math.cos(an) * Math.cos(c.gamma));
  const rhoM = (i.q * m) / 2;
  const Rtip = c.de2 / 2;
  const d = c.a - Rtip;
  const ra1 = rhoM + m;
  const b = i.body.b;
  return {
    a: c.a,
    r2: (m * i.z) / 2,
    rk: c.rk,
    Rtip,
    b,
    px,
    lead: (i.z1 * px) / TAU,
    s: i.hand === "left" ? -1 : 1,
    rhoM,
    tanA: Math.tan(i.alpha * DEG),
    half0: (px / 2 + jx) / 2,
    rhoHi: c.a - c.df2 / 2,
    wC: Math.sqrt(Math.max(0, c.rk ** 2 - d ** 2)),
    wLim: Math.min(b / 2, Math.sqrt(Math.max(0, ra1 ** 2 - d ** 2))),
    z: i.z,
    m,
  };
}

/** vnější obrys kola v řezu w: toroid hrdla, nebo válec d_e2 */
export const outerR = (e: WormEnv, w: number) => (Math.abs(w) < e.wC ? e.a - Math.sqrt(e.rk * e.rk - w * w) : e.Rtip);
/** dno zubové mezery v řezu w (hrana hlavy frézy) */
export const rootR = (e: WormEnv, w: number) => e.a - Math.sqrt(e.rhoHi * e.rhoHi - w * w);

/** Y stěny závitu v řezu w na poloměru ρ (poloha šneku t = 0): side +1 = spodní stěna závitu nad zubem 0, −1 = horní stěna závitu pod ním */
function wallY(e: WormEnv, side: 1 | -1, rho: number, w: number): number {
  const h = e.half0 + (e.rhoM - rho) * e.tanA;
  return side * (e.px / 2 - h) + e.s * e.lead * Math.asin(w / rho);
}

/** úhel bodu stěny v soustavě kola (se znaménkem strany: minimalizuje se); σ ∈ [−1, 1] = větev (znaménko Y) × poloha mezi ρ_R a hlavou frézy */
function theta(e: WormEnv, side: 1 | -1, w: number, R: number, rhoR: number, sg: number): number {
  const rho = rhoR + (e.rhoHi - rhoR) * Math.abs(sg);
  const X = e.a - Math.sqrt(Math.max(0, rho * rho - w * w));
  const Y = (sg < 0 ? -1 : 1) * Math.sqrt(Math.max(0, R * R - X * X));
  return side * (Math.atan2(Y, X) - (Y - wallY(e, side, rho, w)) / e.r2);
}

function golden(f: (x: number) => number, lo: number, hi: number): [number, number] {
  const g = (Math.sqrt(5) - 1) / 2;
  let a = lo;
  let b = hi;
  let c = b - g * (b - a);
  let d = a + g * (b - a);
  let fc = f(c);
  let fd = f(d);
  for (let k = 0; k < 90 && b - a > 1e-14; k++) {
    if (fc < fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - g * (b - a);
      fc = f(c);
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + g * (b - a);
      fd = f(d);
    }
  }
  const fa = f(lo);
  const fb = f(hi);
  const x = (a + b) / 2;
  const fx = f(x);
  // kraj intervalu (hrana frézy, bod na spojnici os) může být skutečné minimum
  return fx <= fa && fx <= fb ? [x, fx] : fa <= fb ? [lo, fa] : [hi, fb];
}

/**
 * Úhel boku zubu 0 na poloměru R v řezu w: strana +1 = bok k vyšším úhlům (nejmenší úhel, kam závit sáhne), −1 = bok
 * k nižším úhlům (největší). `corner` = úhel, kam sáhne samotná hrana hlavy frézy (přechodová křivka).
 */
export function flankAngle(e: WormEnv, side: 1 | -1, w: number, R: number): { th: number; corner: number } {
  const R0 = rootR(e, w);
  if (R <= R0 + 1e-12) {
    const th = wallY(e, side, e.rhoHi, w) / e.r2;
    return { th, corner: th };
  }
  const rhoR = Math.sqrt((e.a - R) ** 2 + w * w);
  const f = (sg: number) => theta(e, side, w, R, rhoR, sg);
  const N = 96;
  const xs: number[] = [];
  const fs: number[] = [];
  for (let k = 0; k <= N; k++) {
    const x = -1 + (2 * k) / N;
    xs.push(x);
    fs.push(f(x));
  }
  const corner = Math.min(fs[0], fs[N]);
  // všechna místní minima hrubého vzorkování (zpravidla jedno nebo dvě), každé zpřesnit
  let best = Infinity;
  for (let k = 0; k <= N; k++) {
    const l = k > 0 ? fs[k - 1] : Infinity;
    const rr = k < N ? fs[k + 1] : Infinity;
    if (fs[k] <= l && fs[k] <= rr) best = Math.min(best, golden(f, xs[Math.max(0, k - 1)], xs[Math.min(N, k + 1)])[1]);
  }
  return { th: side * best, corner: side * corner };
}

/** počty úseků jedné řady: pata boku (přechodová křivka), bok, hlava, dno */
const N_FILLET = 8;
const N_FLANK = 16;
const N_TIP = 4;
const N_ROOT = 6;
/**
 * Dělení boku na „patu“ (od dna, body houstnou ke dnu – přechodová křivka je ke dnu tečná) a „bok“ ve stálém podílu výšky
 * zubu: řady sousedních řezů si odpovídají plynule (lom řad mezi řezy by plochu mezi nimi zkřivil o setiny mm).
 */
const F_SPLIT = 0.2;

/**
 * Řez w, čtyři úseky = čtyři plochy na zub a pás: hlava zubu 0 (od boku − k boku +), bok + dolů ke dnu, dno zubové
 * mezery, bok − dalšího zubu nahoru (konec = začátek hlavy otočený o 2π/z). Dno a boky jsou samostatné plochy: daleko od
 * střední roviny (dno nad roztečnou kružnicí) se bok a dno potkávají v ostrém rohu (až ~60°) a jedna záplata přes roh by se
 * mezi body vlnila – obrysové čáry výkresu (HLR) pak „ustřelily“ stovky mm mimo kolo. 3 pásy × 4 plochy na zub: kolo z30
 * má 362 ploch, do 400 ploch (přesná kontrola i STEP úplné) se vejde kolo do z = 33.
 */
export type EnvSection = { w: number; Rroot: number; Rout: number; segs: Vec2[][]; tip: number };

/**
 * Sklon hlavy zubu ve válcových pásech (mimo hrdlo): poloměr hlavy klesá od d_e2/2 na okraji hrdla o TIP_TAPER na mm šířky
 * (na čele kola o desetitisíciny mm). Hlava ležící přesně na válci má normálu všude kolmou k ose a skrývání hran (HLR) by
 * v pohledu podél osy hledalo obrysové čáry po celé ploše (šum proložení, výkres minutu místo sekund) – nepatrný kužel má
 * normálu se stálým znaménkem a obrys v tom pohledu nemá.
 */
export const TIP_TAPER = 1e-4;
/** poloměr hlavy zubu v řezu w (toroid hrdla, mimo hrdlo d_e2/2 s nepatrným sklonem `TIP_TAPER`) */
export const tipR = (e: WormEnv, w: number) => (Math.abs(w) < e.wC ? outerR(e, w) : e.Rtip - TIP_TAPER * (Math.abs(w) - e.wC));

const pol = (R: number, a: number): Vec2 => [R * Math.cos(a), R * Math.sin(a)];

export function envSection(e: WormEnv, w: number): EnvSection {
  const R0 = rootR(e, w);
  const R1 = tipR(e, w);
  const span = R1 - R0;
  if (!(span > 0.05 * e.m)) throw new Error(tr("Šnekové kolo: v rovině {0} mm od střední roviny je zubová mezera mělčí než 0,05·m – zmenšete šířku kola b.", nf(w, 2)));
  /** bok strany sd od dna (R0) k vnějšímu obrysu (R1): pata s body houstnoucími ke dnu, pak bok rovnoměrně */
  const side = (sd: 1 | -1): Vec2[] => {
    const Rs = R0 + F_SPLIT * span;
    const pts: Vec2[] = [];
    for (let k = 0; k < N_FILLET; k++) {
      const u = k / N_FILLET;
      const R = R0 + (Rs - R0) * u * u;
      pts.push(pol(R, flankAngle(e, sd, w, R).th));
    }
    for (let k = 0; k <= N_FLANK; k++) {
      const R = k === N_FLANK ? R1 : Rs + ((R1 - Rs) * k) / N_FLANK;
      pts.push(pol(R, flankAngle(e, sd, w, R).th));
    }
    return pts;
  };
  const lo = side(-1);
  const hi = side(1);
  const thLo = Math.atan2(lo[lo.length - 1][1], lo[lo.length - 1][0]);
  const thHi = Math.atan2(hi[hi.length - 1][1], hi[hi.length - 1][0]);
  const tip = thHi - thLo;
  if (!(tip * R1 > 0.02 * e.m)) throw new Error(tr("Šnekové kolo: zub je v rovině {0} mm od střední roviny na vnějším obrysu Ø{1} špičatý – zmenšete posunutí x nebo zvětšete počet zubů.", nf(w, 2), nf(2 * R1, 2)));
  const tipArc: Vec2[] = [lo[lo.length - 1]];
  for (let k = 1; k < N_TIP; k++) tipArc.push(pol(R1, thLo + (tip * k) / N_TIP));
  tipArc.push(hi[hi.length - 1]);
  const c = Math.cos(TAU / e.z);
  const sn = Math.sin(TAU / e.z);
  const next = lo.map((p): Vec2 => [c * p[0] - sn * p[1], sn * p[0] + c * p[1]]);
  const th0 = Math.atan2(hi[0][1], hi[0][0]);
  const th1 = Math.atan2(next[0][1], next[0][0]);
  const dth = (((th1 - th0) % TAU) + TAU) % TAU;
  if (!(dth > 0 && dth < TAU / e.z)) throw new Error(tr("Šnekové kolo: v rovině {0} mm od střední roviny se zubové mezery na dně překrývají – zmenšete úhel profilu nebo zvětšete počet zubů.", nf(w, 2)));
  const root: Vec2[] = [hi[0]];
  for (let k = 1; k < N_ROOT; k++) root.push(pol(R0, th0 + (dth * k) / N_ROOT));
  root.push(next[0]);
  return { w, Rroot: R0, Rout: R1, tip: tip * R1, segs: [tipArc, [...hi].reverse(), root, next] };
}

/** řezy w (vzestupně) v pásech: [válec] [hrdlo] [válec]; hranice pásů = lomy vnějšího obrysu */
export function envBands(e: WormEnv): number[][] {
  const step = 0.35 * e.m;
  const lin = (a: number, b: number, nMin: number) => {
    const n = Math.max(nMin, Math.ceil((b - a) / step));
    return Array.from({ length: n + 1 }, (_, k) => (k === n ? b : a + ((b - a) * k) / n));
  };
  const L = e.wLim;
  if (e.wC >= L - 1e-9) return [lin(-L, L, 4)];
  return [lin(-L, -e.wC, 2), lin(-e.wC, e.wC, 4), lin(e.wC, L, 2)];
}

/** parametry řady podle délek tětiv (z řezu ve střední rovině – stejné pro všechny řady, ať sousední pásy sdílejí hrany) */
function chordParams(pts: Vec2[]): number[] {
  const t = [0];
  for (let k = 1; k < pts.length; k++) t.push(t[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  return t.map((x) => x / t[t.length - 1]);
}

/**
 * Pásy záplat jednoho zubu šnekového kola pro `toothVolume`: řady = řezy z = b/2 + w, čtyři úseky obrysu (hlava, bok,
 * dno, bok). Kde je kolo širší než dosah šneku, přidá se na obou stranách přímkový pás s profilem krajního řezu.
 */
export function wormWheelGroups(e: WormEnv): PatchGroup[] {
  const bands = envBands(e);
  const cache = new Map<number, EnvSection>();
  const sec = (w: number) => {
    let s = cache.get(w);
    if (!s) cache.set(w, (s = envSection(e, w)));
    return s;
  };
  const mid = sec(0);
  const tus = mid.segs.map((sg, k) => (k === 0 ? Array.from({ length: N_TIP + 1 }, (_, j) => j / N_TIP) : chordParams(sg)));
  const zm = e.b / 2;
  const grids = (rows: { z: number; s: EnvSection }[]): PatchGroup => ({
    grids: tus.map((tu, k) => ({ rows: rows.map((r) => r.s.segs[k].map((p) => [p[0], p[1], r.z])), tu }) as unknown as PatchGridData),
    tv: rows.map((r) => r.z),
  });
  const out: PatchGroup[] = [];
  const clamp = e.wLim < e.b / 2 - 1e-9;
  // krajní pás mimo dosah šneku: profil krajního řezu, k čelu nepatrně radiálně zmenšený (sklon TIP_TAPER – desetitisíciny
  // mm): přesně svislé B-splinové plochy by skrývání hran v pohledu podél osy zpomalily stejně jako hlava na válci
  const inward = (sc: EnvSection, d: number): EnvSection => ({ ...sc, segs: sc.segs.map((pts) => pts.map((p): Vec2 => { const k = 1 - d / Math.hypot(p[0], p[1]); return [p[0] * k, p[1] * k]; })) });
  const dz = zm - e.wLim;
  if (clamp) out.push(grids([{ z: 0, s: inward(sec(-e.wLim), TIP_TAPER * dz) }, { z: zm - e.wLim, s: sec(-e.wLim) }]));
  for (const band of bands) out.push(grids(band.map((w) => ({ z: zm + w, s: sec(w) }))));
  if (clamp) out.push(grids([{ z: zm + e.wLim, s: sec(e.wLim) }, { z: e.b, s: inward(sec(e.wLim), TIP_TAPER * dz) }]));
  return out;
}

/** nejmenší tloušťka hlavy zubu přes všechny řezy stavby (mm na oblouku) – pro kontrolu špičatého zubu */
export function minTipThickness(e: WormEnv): number {
  let t = Infinity;
  for (const band of envBands(e)) {
    for (const w of band) {
      const R1 = tipR(e, w);
      t = Math.min(t, R1 * (flankAngle(e, 1, w, R1).th - flankAngle(e, -1, w, R1).th));
    }
  }
  return t;
}
