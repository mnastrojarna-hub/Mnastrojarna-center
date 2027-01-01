/**
 * MO28-105: nástroje řady děr, které se navzájem nedotýkají, se sloučí do jednoho tvaru bez jádrových operací. Sčítání po jednom
 * je u 72 děr 71 operací, každá nad stále větším tvarem; výsledek je týž – tělesa vedle sebe.
 */
import * as r from "replicad";

type Shape = r.Shape3D;
const GAP = 1e-2; // mm

/** `null` = některé dva nástroje se mohou dotýkat (nebo jich je málo) – sečte je jádro */
export function joinApart(tools: readonly Shape[]): Shape | null {
  if (tools.length < 3) return null;
  const boxes = tools.map((t) => t.boundingBox.bounds);
  for (let i = 0; i < boxes.length; i++)
    for (let j = 0; j < i; j++) {
      const [a, b] = [boxes[i], boxes[j]];
      if ([0, 1, 2].every((k) => a[0][k] < b[1][k] + GAP && b[0][k] < a[1][k] + GAP)) return null;
    }
  return r.makeCompound([...tools]) as unknown as Shape;
}
