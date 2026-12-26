/**
 * TV27-01: tvary na jeden klik, které mezi primitivy chyběly – hranol a jehlan s N hranami (3–100), klín a prstenec.
 * Čísla a kontroly bez jádra (formulář, táhla v modelu, výkres, text i testy z nich čtou totéž); těleso staví `prims.ts`.
 *
 * Tvar stojí v počátku na rovině XY a roste po +Z; natočení 0 = roh na ose +X (u šestihranu jsou dvě plochy kolmé na Y).
 */
import { tr } from "../i18n";

export type Data = Record<string, unknown>;
export type SizeBy = "flats" | "corners" | "side";
export const N_MIN = 3;
export const N_MAX = 100;
export const PRISM = "prim.prism";
export const PYRAMID = "prim.pyramid";
export const WEDGE = "prim.wedge";
export const TORUS = "prim.torus";
export const PRIM_EXTS = [PRISM, PYRAMID, WEDGE, TORUS] as const;
export type PrimExt = (typeof PRIM_EXTS)[number];
export const isPrimExt = (e: string | undefined): e is PrimExt => (PRIM_EXTS as readonly string[]).includes(e ?? "");

const n = (d: Data, k: string, def = NaN) => (typeof d[k] === "number" && Number.isFinite(d[k] as number) ? (d[k] as number) : def);

/** poloměr opsané kružnice z rozměru přes plochy / přes rohy / z délky strany */
export function circumR(sides: number, size: number, by: SizeBy): number {
  const a = Math.PI / sides;
  return by === "corners" ? size / 2 : by === "side" ? size / (2 * Math.sin(a)) : size / (2 * Math.cos(a));
}
/** rozměr v daném druhu zadání z poloměru opsané kružnice (přepnutí druhu nesmí změnit tvar) */
export function sizeFromR(sides: number, R: number, by: SizeBy): number {
  const a = Math.PI / sides;
  return by === "corners" ? 2 * R : by === "side" ? 2 * R * Math.sin(a) : 2 * R * Math.cos(a);
}

export type PolySpec = { n: number; by: SizeBy; R: number; /** horní poloměr (jehlan 0 = špička) */ Rt: number; h: number; angle: number };

/** hranol / jehlan z dat prvku; chybné zadání = česká hláška, co opravit */
export function polySpec(ext: string, d: Data): PolySpec {
  const pyr = ext === PYRAMID;
  const what = pyr ? tr("Jehlan") : tr("Hranol");
  const N = n(d, "n");
  if (!Number.isInteger(N)) throw new Error(tr("{0}: počet hran musí být celé číslo ({1}–{2}).", what, N_MIN, N_MAX));
  if (N < N_MIN || N > N_MAX) throw new Error(tr("{0}: počet hran je {1} – zadejte {2} až {3} (víc hran už vypadá jako válec: použijte Válec nebo Kužel).", what, N, N_MIN, N_MAX));
  const by: SizeBy = d.sizeBy === "corners" || d.sizeBy === "side" ? d.sizeBy : "flats";
  const size = n(d, "size");
  if (!(size > 0)) throw new Error(by === "flats" ? tr("{0}: rozměr přes plochy (otvor klíče) musí být větší než 0.", what) : by === "corners" ? tr("{0}: rozměr přes rohy musí být větší než 0.", what) : tr("{0}: délka strany musí být větší než 0.", what));
  const h = n(d, "height");
  if (!(h > 0)) throw new Error(tr("{0}: výška musí být větší než 0.", what));
  const R = circumR(N, size, by);
  let Rt = R;
  if (pyr) {
    const top = n(d, "top", 0);
    if (top < 0) throw new Error(tr("Jehlan: horní rozměr nesmí být záporný (0 = špička)."));
    Rt = top > 0 ? circumR(N, top, by) : 0;
    if (Math.abs(Rt - R) < 1e-7) throw new Error(tr("Jehlan: horní a dolní rozměr jsou stejné – to je hranol, použijte Hranol, nebo horní rozměr změňte."));
  }
  return { n: N, by, R, Rt, h, angle: n(d, "angle", 0) };
}

export type WedgeSpec = { x: number; y: number; z: number; /** délka horní plochy (0 = ostrá hrana) */ top: number };
export function wedgeSpec(d: Data): WedgeSpec {
  const [x, y, z, top] = [n(d, "x"), n(d, "y"), n(d, "z"), n(d, "top", 0)];
  if (!(x > 0 && y > 0 && z > 0)) throw new Error(tr("Klín: délka, šířka a výška musí být větší než 0."));
  if (top < 0) throw new Error(tr("Klín: délka nahoře nesmí být záporná (0 = ostrá hrana)."));
  if (Math.abs(top - x) < 1e-7) throw new Error(tr("Klín: délka nahoře se rovná délce dole – to je kvádr, použijte Kvádr, nebo délku nahoře změňte."));
  return { x, y, z, top };
}

export type TorusSpec = { /** poloměr střední kružnice */ R: number; /** poloměr průřezu */ r: number };
export function torusSpec(d: Data): TorusSpec {
  const [D, w] = [n(d, "outer"), n(d, "section")];
  if (!(D > 0 && w > 0)) throw new Error(tr("Prstenec: vnější průměr a průměr průřezu musí být větší než 0."));
  if (!(D > 2 * w + 1e-7)) throw new Error(tr("Prstenec: vnější průměr {0} je na průřez {1} malý – musí být větší než dvojnásobek průřezu, jinak zmizí díra uprostřed.", fmtN(D), fmtN(w)));
  return { R: (D - w) / 2, r: w / 2 };
}
const fmtN = (v: number) => String(Math.round(v * 1000) / 1000).replace(".", ",");

/** rohy podstavy (nebo horní plochy) hranolu / jehlanu v rovině */
export function ringPts(s: PolySpec, R: number, z: number): [number, number, number][] {
  const a0 = (s.angle * Math.PI) / 180;
  return Array.from({ length: s.n }, (_, i) => {
    const a = a0 + (2 * Math.PI * i) / s.n;
    return [R * Math.cos(a), R * Math.sin(a), z];
  });
}

/** přesný objem a povrch ze vzorce (náhled čísel ve formuláři, testy proti jádru) */
export function primMeasure(ext: string, d: Data): { volume: number; area: number } {
  if (ext === WEDGE) {
    const { x, y, z, top } = wedgeSpec(d);
    const base = ((x + top) / 2) * z;
    return { volume: base * y, area: 2 * base + y * (x + top + z + Math.hypot(x - top, z)) };
  }
  if (ext === TORUS) {
    const { R, r } = torusSpec(d);
    return { volume: 2 * Math.PI ** 2 * R * r * r, area: 4 * Math.PI ** 2 * R * r };
  }
  const s = polySpec(ext, d);
  const a = Math.PI / s.n;
  const A = (R: number) => s.n * R * R * Math.sin(a) * Math.cos(a);
  const slant = Math.hypot(s.h, (s.R - s.Rt) * Math.cos(a));
  return {
    volume: (s.h / 3) * (A(s.R) + A(s.Rt) + Math.sqrt(A(s.R) * A(s.Rt))),
    area: A(s.R) + A(s.Rt) + s.n * (s.R + s.Rt) * Math.sin(a) * slant,
  };
}

export type Tri = { positions: number[]; indices: number[] };
/** trojúhelníky tvaru v jeho vlastních souřadnicích – jen průhledný náhled při tažení, ne model */
export function primPreview(ext: string, d: Data): Tri {
  const P: number[] = [];
  const I: number[] = [];
  const v = (p: readonly number[]) => (P.push(p[0], p[1], p[2]), P.length / 3 - 1);
  const poly = (pts: readonly (readonly number[])[]) => {
    const k = pts.map(v);
    for (let i = 1; i + 1 < k.length; i++) I.push(k[0], k[i], k[i + 1]);
  };
  if (ext === WEDGE) {
    const { x, y, z, top } = wedgeSpec(d);
    const f = (yy: number) => (top > 0 ? [[0, yy, 0], [x, yy, 0], [top, yy, z], [0, yy, z]] : [[0, yy, 0], [x, yy, 0], [0, yy, z]]);
    const [a, b] = [f(0), f(y)];
    poly(a);
    poly([...b].reverse());
    a.forEach((_, i) => poly([a[i], b[i], b[(i + 1) % a.length], a[(i + 1) % a.length]]));
    return { positions: P, indices: I };
  }
  if (ext === TORUS) {
    const { R, r } = torusSpec(d);
    const [U, W] = [48, 16];
    for (let i = 0; i < U; i++)
      for (let j = 0; j < W; j++) {
        const [a, b] = [(2 * Math.PI * i) / U, (2 * Math.PI * j) / W];
        v([(R + r * Math.cos(b)) * Math.cos(a), (R + r * Math.cos(b)) * Math.sin(a), r * Math.sin(b)]);
      }
    const id = (i: number, j: number) => (i % U) * W + (j % W);
    for (let i = 0; i < U; i++) for (let j = 0; j < W; j++) I.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1));
    return { positions: P, indices: I };
  }
  const s = polySpec(ext, d);
  const lo = ringPts(s, s.R, 0);
  const hi = ringPts(s, s.Rt, s.h);
  poly([...lo].reverse());
  if (s.Rt > 0) poly(hi);
  lo.forEach((_, i) => {
    const j = (i + 1) % s.n;
    poly(s.Rt > 0 ? [lo[i], lo[j], hi[j], hi[i]] : [lo[i], lo[j], [0, 0, s.h]]);
  });
  return { positions: P, indices: I };
}
