/**
 * Vnější závit na dílu, který není rotační (šroub se šestihrannou hlavou, čep na desce): označení „M8-6g“ jako kóta přes
 * čep na jeho volném konci a délka závitu podél osy. Rotační díl je měl už dřív (drawing-dims.ts `turnedDims`), u ostatních
 * označení na výkrese chybělo a dokótovat hlásilo „rozměr je známý jen hodnotou z historie modelu“.
 */
import { threadByName } from "../defaults";
import { placementOf } from "../placements";
import type { ThreadView } from "../thread-spec";
import type { Vec3 } from "../types";

const AXV: Record<string, Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };

/** závit čepu: `free` / `root` = konce závitu na ose (volný konec dál od středu dílu), předpona a přípona kóty */
export type ShaftThread = { free: Vec3; root: Vec3; dir: Vec3; r: number; len: number; prefix: string; suffix: string };

/** vnější závit s osou ve směru osy modelu; null = vnitřní, šikmý nebo neznámé označení */
export function shaftThread(f: ThreadView, bbox: readonly [Vec3, Vec3] | null): ShaftThread | null {
  const t = threadByName(f.designation);
  if (f.internal || !t || !(f.length > 0)) return null;
  const pl = placementOf(f) ?? { position: f.position, dir: f.dirDef?.kind === "vector" ? f.dirDef.v : (AXV[f.dirDef?.kind === "axis" ? f.dirDef.axis : (f.axis ?? "Z")] ?? AXV.Z) };
  const n = Math.hypot(...pl.dir) || 1;
  const dir = pl.dir.map((x) => x / n) as Vec3;
  const k = dir.findIndex((x) => Math.abs(x) > 0.999999);
  if (k < 0) return null;
  const p = pl.position;
  let q = p.map((x, i) => x + dir[i] * f.length) as Vec3;
  if (bbox) q = q.map((x, i) => (i === k ? Math.min(bbox[1][i], Math.max(bbox[0][i], x)) : x)) as Vec3; // výběh za konec čepu
  const mid = bbox ? (bbox[0][k] + bbox[1][k]) / 2 : p[k];
  const far = Math.abs(q[k] - mid) >= Math.abs(p[k] - mid);
  const m = /^M(\d+(?:[.,]\d+)?)(.*)$/.exec(t.name);
  return { free: far ? q : p, root: far ? p : q, dir, r: t.d / 2, len: f.length, prefix: "M", suffix: `${m?.[2] ?? ""}-${f.cls}` };
}
