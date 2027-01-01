/**
 * Přesné oblouky čar výkresu (vlna 24, balík K5 – nálezy A3, E5): oblouk R250 byl v PDF / DWG lomenou čárou s viditelnými
 * úseky. Projekce (cad/drawing.ts `pathToPolys`) teď nese u čáry, která je kruhovým obloukem, jeho přesný popis a výstupy
 * ho zapíší analyticky: SVG příkaz A, PDF Bézierovy křivky po ≤ 45°, DXF / DWG entity ARC / CIRCLE. Body čáry zůstávají
 * (husté – `arcStep`) pro výpočty listu (překryvy, obálky, ořez detailu). Čisté funkce bez závislostí (sdílí je i DWG a PDF).
 */
import type { Vec2 } from "./types";

/**
 * Přesný kruhový oblouk čáry (vlna 24, K5 – A3, E5): střed, poloměr, počáteční úhel a rozsah [rad] v souřadnicích čáry (y dolů,
 * atan2; ±2π = celá kružnice). SVG, PDF, DXF i DWG ho zapíší analyticky (oblouk / Bézier / ARC / CIRCLE), ne lomenou čarou;
 * platí jen, když krajní body `pts` leží na jeho koncích (oříznutá čára bez přepočtu oblouku se zapíše jako lomená čára).
 */
export type PolyArc = { c: Vec2; r: number; a0: number; da: number };

const TWO_PI = 2 * Math.PI;

/** úhlový krok náhrady oblouku: tětivová odchylka ≤ 0,005 mm (mm modelu), krok 0,5°–7,5° – R250 už není viditelně lomený */
export function arcStep(r: number): number {
  const byTol = r > 0.005 ? 2 * Math.acos(1 - 0.005 / r) : Math.PI;
  return Math.max(Math.PI / 360, Math.min(Math.PI / 24, byTol));
}
/** body oblouku (bez počátečního bodu) s krokem `arcStep` */
export function arcSamples(a: PolyArc): Vec2[] {
  const n = Math.max(2, Math.min(1440, Math.ceil(Math.abs(a.da) / arcStep(a.r))));
  const out: Vec2[] = [];
  for (let k = 1; k <= n; k++) {
    const t = a.a0 + (a.da * k) / n;
    out.push([a.c[0] + a.r * Math.cos(t), a.c[1] + a.r * Math.sin(t)]);
  }
  return out;
}
/** bod oblouku na úhlu `t` */
const arcAt = (a: PolyArc, t: number): Vec2 => [a.c[0] + a.r * Math.cos(t), a.c[1] + a.r * Math.sin(t)];
/**
 * Oblouk čáry je pořád platný: krajní body `pts` leží na koncích oblouku (tolerance 0,02 mm nebo 0,1 % poloměru). Čára
 * oříznutá / zkrácená bez přepočtu oblouku tak nikdy nezapíše oblouk, který na listu není.
 */
export function polyArcOk(p: { pts: Vec2[]; arc?: PolyArc }): PolyArc | null {
  const a = p.arc;
  if (!a || p.pts.length < 2 || !(a.r > 0) || !(Math.abs(a.da) > 1e-9) || !Number.isFinite(a.c[0] + a.c[1] + a.a0 + a.da)) return null;
  const tol = Math.max(0.02, a.r * 1e-3);
  const s = arcAt(a, a.a0);
  const e = arcAt(a, a.a0 + a.da);
  const p0 = p.pts[0];
  const p1 = p.pts[p.pts.length - 1];
  if (!(Math.hypot(s[0] - p0[0], s[1] - p0[1]) <= tol && Math.hypot(e[0] - p1[0], e[1] - p1[1]) <= tol)) return null;
  // body čáry postupují po oblouku jedním směrem (souhra x3a × R19): čára tam a zpět po téže kružnici má krajní body na
  // koncích kratšího oblouku, ale kreslí víc – zapíše se lomenou čarou, ne obloukem, který by část čáry vynechal
  let travel = 0;
  for (let k = 1; k < p.pts.length; k++) {
    let d = (Math.atan2(p.pts[k][1] - a.c[1], p.pts[k][0] - a.c[0]) - Math.atan2(p.pts[k - 1][1] - a.c[1], p.pts[k - 1][0] - a.c[0])) % TWO_PI;
    if (d > Math.PI) d -= TWO_PI;
    if (d <= -Math.PI) d += TWO_PI;
    if (Math.sign(d) === -Math.sign(a.da) && Math.abs(d) * a.r > tol) return null;
    travel += Math.abs(d);
  }
  return travel * a.r <= Math.abs(a.da) * a.r + 2 * tol ? a : null;
}
/** oblouk přenesený podobností (posun + měřítko `k` + otočení o `th` rad) – `f` = zobrazení bodu */
export function mapArc(a: PolyArc, f: (q: Vec2) => Vec2, k: number, th = 0): PolyArc {
  return { c: f(a.c), r: a.r * k, a0: a.a0 + th, da: a.da };
}
/** úsek oblouku, který pokrývají body `pts` (oříznutá část – detail): úhly krajních bodů a rozsah po bodech */
export function subArc(a: PolyArc, pts: Vec2[]): PolyArc | undefined {
  if (pts.length < 2) return undefined;
  const ang = (q: Vec2) => Math.atan2(q[1] - a.c[1], q[0] - a.c[0]);
  let da = 0;
  for (let i = 1; i < pts.length; i++) {
    let d = (ang(pts[i]) - ang(pts[i - 1])) % (2 * Math.PI);
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d <= -Math.PI) d += 2 * Math.PI;
    da += d;
  }
  return Math.abs(da) > 1e-9 ? { c: a.c, r: a.r, a0: ang(pts[0]), da: Math.max(-2 * Math.PI, Math.min(2 * Math.PI, da)) } : undefined;
}

/**
 * Posune zaokrouhlení konců střed oblouku SVG? SVG střed nezná, dopočítá ho z konců a poloměru – u oblouku blízkého
 * půlkružnici (nebo celé kružnici) udělá tisícina milimetru na konci i desetiny ve středu a čára na výkrese uhne.
 */
function svgArcMoves(a: PolyArc, t0: number, da: number, f: (n: number) => string): boolean {
  const at = (t: number): Vec2 => [Number(f(a.c[0] + a.r * Math.cos(t))), Number(f(a.c[1] + a.r * Math.sin(t)))];
  const [p, e] = [at(t0), at(t0 + da)];
  const [dx, dy] = [(e[0] - p[0]) / 2, (e[1] - p[1]) / 2];
  const d = Math.hypot(dx, dy);
  if (!(d > 0)) return false; // kratší než zaokrouhlení
  const r = Math.max(Number(f(a.r)), d);
  const k = (Math.sqrt(r * r - d * d) / d) * (Math.abs(da) > Math.PI === da > 0 ? -1 : 1);
  return Math.hypot((p[0] + e[0]) / 2 - k * dy - a.c[0], (p[1] + e[1]) / 2 + k * dx - a.c[1]) > 0.005; // zpětné čtení dovolí 0,02 mm a samo čte oblouk po úsecích s odchylkou do 0,01
}

/** cesta SVG oblouku (y dolů – kladný rozsah = sweep 1); celá kružnice = dva půloblouky, nepřesně určený oblouk = čtvrtiny */
export function svgArcPath(a: PolyArc, f: (n: number) => string = (n) => String(n)): string {
  const P = (t: number) => `${f(a.c[0] + a.r * Math.cos(t))} ${f(a.c[1] + a.r * Math.sin(t))}`;
  const sw = a.da > 0 ? 1 : 0;
  // celá kružnice dvěma půloblouky: i „skoro celá“ z projekce (2π − 6e-8 u děr se závitem) – oblouk SVG se shodným počátkem
  // a koncem (po zaokrouhlení) prohlížeč vůbec nenakreslí a zpětné čtení (R19) ho postrádá
  const full = Math.abs(a.da) >= TWO_PI - 1e-6 || (Math.abs(a.da) > Math.PI && P(a.a0) === P(a.a0 + a.da));
  const half = a.da / 2;
  if (full ? svgArcMoves(a, a.a0, half, f) || svgArcMoves(a, a.a0 + half, half, f) : svgArcMoves(a, a.a0, a.da, f)) {
    const n = Math.max(2, Math.ceil(Math.abs(a.da) / (Math.PI / 2) - 1e-9));
    let d = `M ${P(a.a0)}`;
    for (let i = 1; i <= n; i++) d += ` A ${f(a.r)} ${f(a.r)} 0 0 ${sw} ${P(full && i === n ? a.a0 : a.a0 + (a.da * i) / n)}`;
    return d;
  }
  if (full) return `M ${P(a.a0)} A ${f(a.r)} ${f(a.r)} 0 0 ${sw} ${P(a.a0 + half)} A ${f(a.r)} ${f(a.r)} 0 0 ${sw} ${P(a.a0)}`;
  return `M ${P(a.a0)} A ${f(a.r)} ${f(a.r)} 0 ${Math.abs(a.da) > Math.PI ? 1 : 0} ${sw} ${P(a.a0 + a.da)}`;
}

/**
 * Oblouk listu (y dolů) → oblouk DXF / DWG (y nahoru, úhly proti směru hodin od počátečního ke koncovému): počáteční
 * a koncový úhel [rad, 0…2π) a celá kružnice. Úhel listu θ odpovídá úhlu −θ v DXF.
 */
export function cadArcAngles(a: PolyArc): { full: boolean; start: number; end: number } {
  const norm = (t: number) => ((t % TWO_PI) + TWO_PI) % TWO_PI;
  if (Math.abs(a.da) >= TWO_PI - 1e-6) return { full: true, start: 0, end: TWO_PI };
  return a.da > 0 ? { full: false, start: norm(-(a.a0 + a.da)), end: norm(-a.a0) } : { full: false, start: norm(-a.a0), end: norm(-(a.a0 + a.da)) };
}

