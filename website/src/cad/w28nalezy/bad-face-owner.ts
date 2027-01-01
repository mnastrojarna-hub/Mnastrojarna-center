/** Vlna 28 (MT28-18): soubor STEP neprošel přesnou kontrolou – ke kterým prvkům patří jeho vadné plochy. */
import * as r from "replicad";
import { buildShape, cachedSteps } from "../build";
import { faceOwner } from "../face-owner";
import { resolveDoc } from "../params";
import type { CadDoc, Vec3 } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

/** víc ploch se nehledá: pro opravu stačí první prvky a každá plocha stojí porovnání se všemi kroky stavby */
const MAX = 6;

const mid = (f: r.Face): Vec3 => {
  const c = f.center;
  const p: Vec3 = [c.x, c.y, c.z];
  c.delete();
  return p;
};
const far = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** názvy prvků, které vytvořily plochy `ids` (od 1) tělesa `file` načteného ze souboru dílu `doc` */
export async function badFaceFeatures(doc: CadDoc, file: r.AnyShape, ids: readonly number[]): Promise<string[]> {
  if (doc.kind === "assembly" || !ids.length) return [];
  const { body, bodies } = await buildShape(doc, Infinity, { preferActive: true, steps: true });
  const out = new Set<string>();
  try {
    if (!body) return [];
    const { features } = resolveDoc(doc).doc;
    const steps = cachedSteps(doc);
    const got = (file as r.Shape3D).faces;
    const own = body.faces;
    for (const id of ids.slice(0, MAX)) {
      const f = got[id - 1];
      if (!f) continue;
      const at = mid(f);
      // zapisovač pořadí ploch drží; po náhradě plochy rozhodne nejbližší těžiště
      let k = own[id - 1] && far(mid(own[id - 1]), at) < 0.01 ? id - 1 : -1;
      if (k < 0) own.forEach((g, i) => (k = k < 0 || far(mid(g), at) < far(mid(own[k]), at) ? i : k));
      const o = k < 0 ? null : faceOwner(body, k, undefined, steps, features);
      if (o) out.add(features[o.index].name);
    }
  } catch (bug0) {
    noteBug(bug0, "bad-face-owner");
  } finally {
    for (const b of bodies) if (b.shape !== body) b.shape.delete();
    body?.delete();
  }
  return [...out];
}
