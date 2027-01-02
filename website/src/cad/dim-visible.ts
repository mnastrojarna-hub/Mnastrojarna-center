/**
 * Viditelná část přidaného osového kvádru (RES9-ZAPUSTENY, vlna 24 kolo 11).
 *
 * Kvádr osazení zapuštěný do desky (`kvádr 40 30 15 v 30 15 5` na desce výšky 10) má spodní stěnu UVNITŘ desky – ve výsledném
 * tělese ta stěna není, na díle ji nejde změřit a v žádném pohledu není vidět. Výrobně tvar určuje část kvádru od plochy, ze
 * které vystupuje (horní plocha desky Z 10), k jeho čelu (Z 20): výška nad deskou 10, ne rozměr nástroje 15. Totéž platí pro
 * kvádr visící pod deskou (horní stěna v desce) a pro kvádr zasunutý do boku dílu.
 *
 * Z výtahu tělesa (roviny s obálkou hran): stěna kvádru je „zakrytá“, když na její souřadnici není žádná rovina tělesa kolmá na
 * osu, která by zasahovala do půdorysu kvádru; pak viditelná část začíná nejbližší rovinou kolmou na osu uvnitř rozsahu kvádru,
 * která se půdorysu kvádru dotýká a sahá za něj (plocha, ze které kvádr vystupuje – ne dno kapsy uvnitř kvádru). Společné
 * pro Chytré kóty (drawing-dims.ts boxDims) i kontrolu kót R8 (dim-complete.ts checkSheet) – kreslí a požadují totéž.
 */
import type { PartGeom } from "./drawing-dims-geom";
import type { Vec3 } from "./types";

const EPS = 1e-3;

/**
 * Viditelný rozsah kvádru `lo…hi` (souřadnice modelu) na ose `k`, když je jedna jeho stěna zakrytá jiným materiálem; `null`,
 * když jsou vidět obě stěny (rozsah se nemění). `"buried"` (LT28-19, dříky vzpěr podvozku): konec kvádru leží v jiném tvaru a
 * žádná rovina ho nenahrazuje (dřík mezi dvěma oky) – délka kvádru na díle není a nekótuje se; viditelné čelo určuje jeho poloha.
 */
export function visibleBoxSpan(g: Pick<PartGeom, "planes">, lo: Vec3, hi: Vec3, k: 0 | 1 | 2): { lo: number; hi: number } | "buried" | null {
  if (!(hi[k] - lo[k] > EPS)) return null;
  const others = ([0, 1, 2] as const).filter((j) => j !== k);
  const perp = g.planes.filter((p) => !!p.box && Math.abs(Math.abs(p.n[k]) - 1) < 1e-6);
  // rovina zasahuje do vnitřku půdorysu kvádru (obálkou hran) – stěna kvádru na této souřadnici v tělese je
  const into = (b: [Vec3, Vec3]) => others.every((j) => b[0][j] < hi[j] - EPS && b[1][j] > lo[j] + EPS);
  // rovina se půdorysu dotýká (i hranou) a sahá za něj – plocha okolního materiálu, ze které kvádr vystupuje
  const around = (b: [Vec3, Vec3]) => others.every((j) => b[0][j] <= hi[j] + EPS && b[1][j] >= lo[j] - EPS) && others.some((j) => b[0][j] < lo[j] - EPS || b[1][j] > hi[j] + EPS);
  const faceAt = (c: number) => perp.some((p) => Math.abs(p.c[k] - c) < EPS && into(p.box!));
  const loHidden = !faceAt(lo[k]);
  const hiHidden = !faceAt(hi[k]);
  // plocha okolního tvaru přesně na konci kvádru (osazení pod širší deskou) – hrana tam na díle je, rozměr zůstává
  const edgeAt = (c: number) => perp.some((p) => Math.abs(p.c[k] - c) < EPS && around(p.box!));
  const lost = (loHidden && !edgeAt(lo[k])) || (hiHidden && !edgeAt(hi[k]));
  if (loHidden === hiHidden) return loHidden && lost ? "buried" : null;
  const cs = perp.filter((p) => p.c[k] > lo[k] + EPS && p.c[k] < hi[k] - EPS && around(p.box!)).map((p) => p.c[k]);
  if (!cs.length) return lost ? "buried" : null;
  return loHidden ? { lo: Math.max(...cs), hi: hi[k] } : { lo: lo[k], hi: Math.min(...cs) };
}
