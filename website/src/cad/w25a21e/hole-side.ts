/**
 * Vlna 25 kolo 8 (A21, stopa a21e – cizí agent kola 7, T04): díra vrtaná SHORA do čela se zubením (Hirth) nemá na vstupu
 * celou viditelnou kružnici (vstup protíná boky zubů) – generátor kót ji pak bral jako díru „z protější strany“ a psal
 * „2× Ø6 ↧10 / ze spodní strany“. Poznámka strany patří jen díře, jejíž vrtání míří PROTI pohledu (díra zespodu bez
 * pohledu spodní); díra vrtaná od pozorovatele (směr vrtání = směr pohledu) je ze strany pohledu.
 */
import type { Feature, Vec3 } from "../types";

type HoleF = Extract<Feature, { type: "hole" }>;
const AXV: Record<"X" | "Y" | "Z", Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };

/** směr vrtání díry (výchozí proti ose – shora dolů; `flip` po ose) */
export function drillDir(f: HoleF): Vec3 {
  const d = f.dirDef;
  const base = d?.kind === "vector" ? d.v : d?.kind === "axis" ? AXV[d.axis] : AXV[f.axis] ?? [0, 0, 1];
  const n = Math.hypot(base[0], base[1], base[2]) || 1;
  const s = f.flip ? 1 : -1;
  return [(s * base[0]) / n, (s * base[1]) / n, (s * base[2]) / n];
}

/** díra je vrtaná od pozorovatele pohledu; `camD` míří od listu k pozorovateli (pohled shora = +Z), vrtání shora = −Z */
export function drilledFromViewer(f: HoleF, camD: Vec3): boolean {
  const d = drillDir(f);
  return d[0] * camD[0] + d[1] * camD[1] + d[2] * camD[2] < -0.999;
}
