/**
 * MO28-105 / VE28-16: řez výkresu (těleso bez poloviny nebo čtvrtiny před rovinou). U velkých dílů má výsledek vrchol s tolerancí
 * kolem 0,0015 mm, to je pro hledání náhrady (shape-health.ts) podezření a řez se opakoval s tolerancí, měřil a síťoval – 11 s na
 * skříni. Odebrání kvádru, který těleso přesahuje, se přitom dá ověřit přímo z ploch:
 *  - výsledek je platné uzavřené těleso a každá hrana má dvě strany,
 *  - v odebrané oblasti žádná plocha nezůstala a v každé rovině řezu nová plocha je,
 *  - nic se neztratilo: plocha mimo oblast je ve výsledku se stejnou obálkou, proťatá v něm má aspoň kus.
 * Cokoli jiného (i jen neprůkazného) = `false` a výsledek projde úplným hledáním náhrady jako dřív.
 */
import type * as r from "replicad";
import { checkShape } from "../check";
import { sizeOf } from "../fastbox";
import { COARSE, manifoldEdges, maxVertexTolerance } from "../shape-health";
import type { Vec3 } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

/** odebraná oblast (kvádr nástroje) */
export type Cutaway = { lo: Vec3; hi: Vec3 };
type Box = [Vec3, Vec3];
const NEAR = 1e-3;

export function cutawaySure(body: r.Shape3D, out: r.Shape3D, { lo, hi }: Cutaway): boolean {
  try {
    // tolerance vrcholů je běžná pro velikost dílu, nebo ji řez zdědil z tělesa
    if (maxVertexTolerance(out) > Math.max(COARSE * sizeOf(body), 1.01 * maxVertexTolerance(body))) return false;
    const [b0, b1] = body.boundingBox.bounds as Box;
    // stěny nástroje, které těleso protínají (ostatní leží mimo ně)
    const walls = [0, 1, 2].flatMap((k) => [lo[k], hi[k]].filter((at) => at > b0[k] && at < b1[k]).map((at) => ({ k, at })));
    if (!walls.length) return false;
    const inside = ([p, q]: Box, slack: number) => [0, 1, 2].every((k) => p[k] >= lo[k] + slack && q[k] <= hi[k] - slack);
    const on = ([p, q]: Box, w: { k: number; at: number }) => Math.abs(p[w.k] - w.at) < NEAR && Math.abs(q[w.k] - w.at) < NEAR;
    const left = out.faces.map((f) => f.boundingBox.bounds as Box);
    if (left.some((b) => inside(b, NEAR)) || !walls.every((w) => left.some((b) => on(b, w)))) return false;
    // plochy výsledku podle hrubé polohy: celá plocha se v něm musí najít se stejnou obálkou
    const cell = ([p, q]: Box) => [...p, ...q].map((v) => Math.round(v)).join();
    const near = new Map<string, Box[]>();
    for (const b of left) near.set(cell(b), [...(near.get(cell(b)) ?? []), b]);
    const same = (b: Box) => (c: Box) => [0, 1, 2].every((k) => Math.abs(b[0][k] - c[0][k]) < NEAR && Math.abs(b[1][k] - c[1][k]) < NEAR);
    let least = walls.length;
    for (const f of body.faces) {
      const b = f.boundingBox.bounds as Box;
      if (walls.some((w) => on(b, w))) return false; // plocha tělesa v rovině řezu – nerozhoduje se
      if (inside(b, 0)) continue;
      least++;
      const clear = [0, 1, 2].some((k) => b[1][k] <= lo[k] || b[0][k] >= hi[k]);
      if (clear && !near.get(cell(b))?.some(same(b)) && !left.some(same(b))) return false;
    }
    if (left.length < least) return false;
    if (!manifoldEdges(out)) return false;
    const c = checkShape(out);
    return c.valid && c.solids > 0;
  } catch (bug0) {
    noteBug(bug0, "half-cut");
    return false;
  }
}
