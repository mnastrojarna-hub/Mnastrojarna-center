/** LT28-15 – trup draku po skutečných dílech: rovná část z opakovaných oddílů, na koncích zatím zjednodušená příď a záď. */
import { tr } from "../i18n";
import { densityInfo } from "../mass-model";
import type { AsmComponent, Feature } from "../types";
import { ringAt, type Body, type Craft } from "./craft";
import { barrel } from "./frame-body";
import { drill, type Hole } from "./outfit";
import { bodyDoc, fine } from "./solids";

export type BodyBuild = { ends: { name: string; f: Feature[] }[]; root: Pick<AsmComponent, "name" | "source" | "placement">; notes: string[]; shapes: number; sheet: number; kg: number; shell: number };

const part = (b: Body, x0: number, x1: number): Body => ({ skin: b.skin, rings: [ringAt(b, x0), ...b.rings.filter((r) => r.x > x0 + 1e-6 && r.x < x1 - 1e-6), ringAt(b, x1)].map((r, i, a) => ({ ...r, x: i ? (i === a.length - 1 ? x1 : r.x) : x0 })) });

export function buildBody(c: Craft, holes: readonly Hole[], group: string): BodyBuild | null {
  const b = c.body;
  if (!b || !c.detail) return null;
  const rho = densityInfo({ material: c.material }).value ?? 2.7;
  const m = barrel(b, c.detail, holes, c.material, group, rho);
  if (!m) return null;
  const [r0, r1] = [b.rings[0].x, b.rings[b.rings.length - 1].x];
  const mine = (x0: number, x1: number) => drill(holes.filter((h) => Math.min(h.a[0], h.b[0]) - h.r < x1 && Math.max(h.a[0], h.b[0]) + h.r > x0));
  const ends = [
    { name: tr("Příď trupu"), x: [r0, m.x[0]], open: [false, true] as [boolean, boolean] },
    { name: tr("Záď trupu"), x: [m.x[1], r1], open: [true, false] as [boolean, boolean] },
  ].filter((e) => e.x[1] - e.x[0] > 50).map((e) => ({ name: e.name, f: [...bodyDoc(fine(part(b, e.x[0], e.x[1])), e.open), ...mine(e.x[0], e.x[1])] }));
  return { ends, root: { name: m.root.name, source: m.root.source, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } }, notes: m.notes, shapes: m.shapes, sheet: m.sheet, kg: m.root.kg, shell: m.shell };
}
