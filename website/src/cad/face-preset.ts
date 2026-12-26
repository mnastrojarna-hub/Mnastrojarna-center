/**
 * Q-U02 (U1): předvybraná plocha určí počátek Díry a Závitu – ne bod 0;0;0.
 * - Díra na rovinné ploše: počátek ve středu plochy, osa po normále do materiálu (stejně jako klik na plochu ve formuláři).
 * - Závit na válcové ploše: počátek na čele válce / díry (konec plochy po ose), osa válce, délka = délka plochy, označení
 *   podle průměru (vnější: jmenovitý Ø, vnitřní: Ø jádra díry) a vnitřní / vnější podle plochy.
 * Čistá funkce nad geometrií odkazu (`Geo` z jádra), testovaná bez jádra.
 */
import { ALL_THREADS, METRIC_THREADS } from "./defaults";
import type { Geo } from "./refs";
import type { Axis, Vec3 } from "./types";

const AX: Axis[] = ["X", "Y", "Z"];
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const dominant = (n: Vec3) => [0, 1, 2].reduce((a, b) => (Math.abs(n[b]) > Math.abs(n[a]) ? b : a), 0);
const aligned = (n: Vec3, k: number) => Math.abs(Math.abs(n[k]) - 1) < 1e-6;

export type HolePreset = { position: Vec3; axis: Axis; flip: boolean };
export type ThreadPreset = { position: Vec3; axis: Axis; length: number; designation?: string; internal: boolean };

/** Díra: rovinná plocha → střed plochy, osa po normále (flip = normála v záporném směru osy). Jinak null. */
export function holeFromFace(g: Geo | null | undefined): HolePreset | null {
  if (!g?.point || !g.plane || g.radius !== undefined) return null;
  const n = g.plane.normal;
  const k = dominant(n);
  if (!aligned(n, k)) return null; // šikmá plocha: díra se zadá klikem (osa z normály plochy)
  return { position: g.point.map(r3) as Vec3, axis: AX[k], flip: n[k] < 0 };
}

/** Závit: válcová plocha souosá s X / Y / Z → začátek na čele s menší souřadnicí, délka plochy, označení z průměru. */
export function threadFromFace(g: Geo | null | undefined): ThreadPreset | null {
  if (!g?.point || !g.dir || !g.radius || !g.span) return null;
  const d = g.dir;
  const k = dominant(d);
  if (!aligned(d, k)) return null;
  const [t0, t1] = g.span;
  const e0: Vec3 = [g.point[0] + d[0] * t0, g.point[1] + d[1] * t0, g.point[2] + d[2] * t0];
  const e1: Vec3 = [g.point[0] + d[0] * t1, g.point[1] + d[1] * t1, g.point[2] + d[2] * t1];
  const start = e0[k] <= e1[k] ? e0 : e1;
  const dia = g.radius * 2;
  const internal = !!g.inner;
  // vnější: jmenovitý průměr (hrubé stoupání přednostně); vnitřní: průměr jádra díry (vrták pro závit)
  const hit = internal ? METRIC_THREADS.find((t) => Math.abs(t.tap - dia) < 0.05) : METRIC_THREADS.find((t) => Math.abs(t.d - dia) < 0.05) ?? ALL_THREADS.find((t) => Math.abs(t.d - dia) < 0.05);
  return { position: start.map(r3) as Vec3, axis: AX[k], length: r3(t1 - t0), ...(hit ? { designation: hit.name } : {}), internal };
}
