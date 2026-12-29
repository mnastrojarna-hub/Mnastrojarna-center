/**
 * MO28-14: dlouhý díl se stejným průřezem uprostřed (hřídel, trubka, profil) se na výkrese přeruší (ISO 128-3) – místo skoro prázdného
 * A0 vyjde menší list ve větším měřítku. Kóty délek zůstávají skutečné.
 *
 * Tady se jen najde úsek, který se smí vynechat; zda je list s přerušením lepší, rozhodne `výkres auto`.
 */
import type { DrawingResult } from "../drawing";
import type { GBox, PartGeom } from "../drawing-dims-geom";
import type { ViewBreakOpt } from "../drawing-views";
import type { Vec3 } from "../types";

/** označení přerušení založeného automatikou (při dalším `výkres auto` se navrhuje znovu) */
export const AUTO_BREAK = "auto-break";
/** délka dílu proti jeho největšímu příčnému rozměru, od které má přerušení smysl */
const SLIM = 4;
/** nejmenší vynechaná část délky */
const WORTH = 0.25;
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** nejdelší úsek podél osy `k`, ve kterém díl nemá žádnou hranu ani měnící se průřez */
export function constantSpan(g: PartGeom, k: 0 | 1 | 2): [number, number] | null {
  const [lo, hi] = [g.bbox[0][k], g.bbox[1][k]];
  const cuts = new Set<number>([lo, hi]);
  const blocked: [number, number][] = [];
  const put = (box: GBox | undefined, prismatic: boolean) => {
    if (!box) return false;
    const [a, b] = [box[0][k], box[1][k]];
    cuts.add(a);
    cuts.add(b);
    if (!prismatic && b - a > 1e-6) blocked.push([a, b]);
    return true;
  };
  const known =
    g.planes.every((p) => put(p.box, Math.abs(p.n[k]) < 1e-6)) &&
    g.cyls.every((c) => put(c.box, Math.abs(c.dir[k]) > 1 - 1e-9)) &&
    g.cones.every((c) => put(c.box, false)) &&
    g.tori.every((c) => put(c.box, false)) &&
    (g.others ?? []).every((o) => put(o.box, false));
  if (!known) return null; // plocha bez obálky – nejde ověřit, že se nic nevynechá
  const at = [...cuts].sort((a, b) => a - b);
  let best: [number, number] | null = null;
  for (let i = 1; i < at.length; i++) {
    const [a, b] = [at[i - 1], at[i]];
    if (blocked.some(([p, q]) => p < b - 1e-6 && q > a + 1e-6)) continue;
    if (!best || b - a > best[1] - best[0]) best = [a, b];
  }
  return best;
}

export function longBreaks(res: Pick<DrawingResult, "views">, g: PartGeom): ViewBreakOpt[] | null {
  const size = [0, 1, 2].map((k) => g.bbox[1][k] - g.bbox[0][k]);
  const k = size.indexOf(Math.max(...size)) as 0 | 1 | 2;
  const wide = Math.max(...size.filter((_, i) => i !== k));
  if (size[k] < SLIM * wide) return null;
  const span = constantSpan(g, k);
  if (!span) return null;
  // po stranách zbude kus stejného průřezu, aby bylo vidět, co pokračuje
  const len = span[1] - span[0];
  const keep = Math.max(0.05 * len, Math.min(0.2 * len, 0.6 * wide));
  const [from, to] = [Math.round(span[0] + keep), Math.round(span[1] - keep)];
  if (to - from < WORTH * size[k]) return null;
  for (const v of res.views) {
    if (!v.cam || v.key.startsWith("iso")) continue;
    const up = cross(v.cam.d, v.cam.x);
    const [sx, sy] = [v.cam.x[k], up[k]];
    if (Math.abs(sx) > 1 - 1e-6) return [{ id: AUTO_BREAK, view: v.key, axis: "x", from: from * Math.sign(sx), to: to * Math.sign(sx) }];
    if (Math.abs(sy) > 1 - 1e-6) return [{ id: AUTO_BREAK, view: v.key, axis: "y", from: from * Math.sign(sy), to: to * Math.sign(sy) }];
  }
  return null;
}
