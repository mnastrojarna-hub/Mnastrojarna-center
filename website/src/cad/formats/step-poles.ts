/**
 * Koule s okrajem přes pól při zápisu STEP (W27, nález „koule sjednocená se dvěma kroužky“).
 *
 * Proč: když okraj kulové plochy vede přesně pólem koule (kroužek, kapsa nebo díra s hranou v ose koule), má drát plochy
 * výběžek po švu k druhému pólu a zároveň vrchol v prvním. Šev nejde přesunout na jiný poledník (step-seams.ts), protože pól
 * zůstane na okraji. Čtečka OCCT pak při doplňování degenerovaných hran vybere doplněk plochy: koule Ø15 s kroužkem se načetla
 * s objemem 569 místo 2 336 mm³, se dvěma kroužky jako dvě tělesa. Model i 3D křivky v souboru jsou přitom přesné.
 *
 * Co se dělá: plocha dostane záznam téže koule s osou natočenou tak, aby oba póly i celý nultý poledník ležely mimo okraj.
 * Poledník okraj neprotíná, celý tedy leží buď v ploše (pak je vnější drát jako u celé koule a okraje jsou otvory), nebo mimo ni
 * (pak šev v drátu není vůbec). Tady je volba osy a přepočet p-křivek hran na novou kouli, úpravu tvaru dělá step-seams.ts.
 */
import { bezAt, bsplineText, hermPoles } from "./step-pcurves";

export type V3 = [number, number, number];
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: number[], b: number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: number[]): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const anyX = (z: number[]): V3 => unit(cross(z, Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
const TWO_PI = 2 * Math.PI;

/**
 * Osy nové koule z bodů okraje (jednotkové směry, po hranách v pořadí): póly co nejdál od okraje, nultý poledník uprostřed
 * největší mezery, kterou žádná hrana neprochází. Osa, kolem které okraj obíhá, mezeru nemá.
 */
export function sphereFrame(rims: readonly (readonly V3[])[]): { z: V3; x: V3 } | null {
  let best: { score: number; z: V3; x: V3 } | null = null;
  const N = 400;
  for (let k = 0; k < N; k++) {
    const h = 1 - (k + 0.5) / N; // polokoule (osa ±z je stejná), zlatý úhel
    const f = k * 2.399963229728653;
    const z: V3 = [Math.sqrt(1 - h * h) * Math.cos(f), Math.sqrt(1 - h * h) * Math.sin(f), h];
    const clear = Math.acos(Math.min(1, Math.max(...rims.flatMap((r) => r.map((p) => Math.abs(dot(p, z)))))));
    if (clear < 0.02 || (best && clear <= best.score)) continue;
    const x0 = anyX(z);
    const y0 = cross(z, x0);
    // úhly u, které hrany zabírají: mezi sousedními body kratší oblouk
    const iv = rims
      .flatMap((r) => {
        const us = r.map((p) => Math.atan2(dot(p, y0), dot(p, x0)));
        return us.slice(1).map((u, i): [number, number] => {
          const d = u - us[i] - TWO_PI * Math.round((u - us[i]) / TWO_PI);
          const a = d < 0 ? us[i] + d : us[i];
          return [a < -Math.PI ? a + TWO_PI : a, Math.abs(d)];
        });
      })
      .sort((a, b) => a[0] - b[0]);
    let gap = { w: 0, mid: 0 };
    let reach = Math.max(iv[0][0], ...iv.map(([a, w]) => a + w - TWO_PI)); // oblouk přes ±π zakrývá i začátek
    iv.forEach(([a, w], i) => {
      reach = Math.max(reach, a + w);
      const next = i + 1 < iv.length ? iv[i + 1][0] : iv[0][0] + TWO_PI;
      if (next - reach > gap.w) gap = { w: next - reach, mid: (next + reach) / 2 };
    });
    // přesnost řídí hlavně odstup od pólů; mezera pro poledník stačí menší
    const score = Math.min(clear, gap.w * 3);
    if (score < 0.02 || (best && score <= best.score)) continue;
    const [c, s] = [Math.cos(gap.mid), Math.sin(gap.mid)];
    best = { score, z, x: unit([0, 1, 2].map((i) => c * x0[i] + s * y0[i])) };
  }
  return best;
}

export type Frame = { x: V3; y: V3; z: V3 };
export const frameOf = (z: V3, x: V3): Frame => ({ x, y: cross(z, x), z });

/** směr ze středu koule pro (u, v) */
export const sphereDir = (f: Frame, u: number, v: number): V3 => {
  const [cv, sv, cu, su] = [Math.cos(v), Math.sin(v), Math.cos(u), Math.sin(u)];
  return [0, 1, 2].map((i) => cv * (cu * f.x[i] + su * f.y[i]) + sv * f.z[i]) as V3;
};

/** bod, 1. a 2. derivace 3D křivky hrany */
export type Curve3 = (t: number) => [V3, V3, V3];

/** cílová chyba p-křivky (mm ve 3D), nejvíc úseků */
const TARGET = 5e-9;
const MAX_SEG = 4000;

/**
 * P-křivka hrany na kouli (střed O, osy `to`) z její 3D křivky: kvintický Hermitův B-splajn ve stejném parametru, úseky podle
 * zlomů `breaks` půlené, dokud se od průmětu neliší o víc než 5e-9 mm. Ze staré p-křivky počítat nejde, u starého pólu je zvlněná. Vrátí text záznamu
 * Curve2ds a body, nebo null.
 */
export function spherePcurve(c3: Curve3, breaks: readonly number[], O: V3, to: Frame, R: number): { text: string; uv: [number, number][] } | null {
  const [f, l] = [breaks[0], breaks[breaks.length - 1]];
  const val = (t: number, side = 0): [number[], number[], number[]] => {
    const p = c3(t)[0];
    const [, p1, p2] = c3(t + side);
    const rel = p.map((x, i) => x - O[i]);
    const [[a, a1, a2], [b, b1, b2], [c, c1, c2]] = [to.x, to.y, to.z].map((e) => [dot(rel, e), dot(p1, e), dot(p2, e)]);
    const q = Math.hypot(a, b);
    const q1 = (a * a1 + b * b1) / q;
    const q2 = (a1 * a1 + b1 * b1 + a * a2 + b * b2 - q1 * q1) / q;
    const u = Math.atan2(b, a);
    const u1 = (a * b1 - b * a1) / (q * q);
    const m = q * q + c * c;
    const k = q * c1 - c * q1;
    return [
      [u < 0 ? u + TWO_PI : u, Math.atan2(c, q)],
      [u1, k / m],
      [(a * b2 - b * a2) / (q * q) - (2 * u1 * q1) / q, (q * c2 - c * q2) / m - (2 * k * (q * q1 + c * c1)) / (m * m)],
    ];
  };
  // úseky podle zlomů křivky (průsečnice bývá jen C1), každý se půlí zvlášť; ve zlomu derivace z obou stran
  const eps = 1e-11 * (l - f);
  const fit = (a: number, b: number) => {
    const [n0, n1] = [val(a, eps), val(b, -eps)];
    const B = hermPoles(...n0, ...n1, b - a);
    let err = 0;
    for (const s of [0.25, 0.5, 0.75]) {
      const q = val(a + s * (b - a))[0];
      const c = bezAt(B, s);
      err = Math.max(err, R * Math.hypot(Math.cos(q[1]) * (c[0] - q[0]), c[1] - q[1]));
    }
    return { a, b, B, err };
  };
  let segs = breaks.slice(1).map((b, i) => fit(breaks[i], b));
  for (let round = 0; round < 40; round++) {
    if (segs.length > MAX_SEG || segs.some((s) => !Number.isFinite(s.err))) return null;
    if (!segs.some((s) => s.err > TARGET)) break;
    segs = segs.flatMap((s) => (s.err > TARGET ? [fit(s.a, (s.a + s.b) / 2), fit((s.a + s.b) / 2, s.b)] : [s]));
  }
  // společný bod sousedních úseků přesně stejný
  segs.forEach((s, i) => i && (s.B[0] = segs[i - 1].B[5]));
  return { text: bsplineText(segs.map((s) => s.B), [f, ...segs.map((s) => s.b)]), uv: segs.flatMap(({ B }) => [B[0], bezAt(B, 0.5), B[5]]) as [number, number][] };
}
