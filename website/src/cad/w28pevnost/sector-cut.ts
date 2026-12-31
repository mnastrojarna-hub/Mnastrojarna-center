/** MO28-06: výsek rotujícího dílu mezi dvěma rovinami přes osu (klín ∩ těleso) a jeho síť trojúhelníků. */
import * as r from "replicad";
import type { V3 } from "./mesh";
import type { Sector } from "./sector";
import { quiet } from "../w28hlaseni/quiet";

export function cutSector(body: r.AnyShape, s: Sector, n: number, p: V3, d: V3): { vertices: number[]; triangles: number[]; faceGroups: number[] } | null {
  const R = 1.2 * s.r1;
  const over = 0.05 * (s.z1 - s.z0) + 1;
  const l = Math.hypot(...d);
  const z = s.z0 - over;
  const origin = p.map((c, k) => c + (z * d[k]) / l) as V3;
  const w = Math.PI / n;
  // vrcholy klínu; přes 90° i prostřední bod, aby klín obsáhl celý poloměr
  const steps = Math.max(1, Math.ceil(w / (Math.PI / 4)));
  const pen = r.draw([0, 0]);
  for (let i = 0; i <= steps; i++) {
    const a = s.a0 + (w * i) / steps;
    pen.lineTo([R * Math.cos(a), R * Math.sin(a)]);
  }
  try {
    const wedge = (pen.close().sketchOnPlane(new r.Plane(origin, s.e1, d)) as r.Sketch).extrude(s.z1 - s.z0 + 2 * over);
    const part = (body as r.Solid).intersect(wedge as never) as unknown as r.AnyShape;
    const m = part.mesh({ tolerance: Math.max(1e-3, 2e-4 * s.r1 * Math.sin(w)), angularTolerance: 0.1 });
    return { vertices: m.vertices, triangles: m.triangles, faceGroups: m.faceGroups.flatMap((g, k) => [g.start, g.count, k]) };
  } catch (e) {
    // jádro klín neodřízlo – spočítá se celý díl
    return quiet(e, "strength.sector", null);
  }
}
