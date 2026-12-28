/**
 * Vlna 24, kolo 8 (xb, RES7-XV-PL022-OBLOUK): jeden verdikt prvku „Prodloužit přes hranu (G1/G2)“.
 *
 * Dřív prvek hlásil ✓ „těleso platné + N volných ploch“ podle rychlé kontroly, zatímco `kontrola přesně` téhož modelu
 * hlásila NEPLATNÉ (pás prodloužení: hrana mimo plochu v toleranci) a export ⚠ geom.exact-invalid. Rovinné plochy mají
 * teď přesný pás (surf-plane-strip.ts); pro ostatní plochy se každá plocha sešitá se svými pásy přesně zkontroluje:
 *  1. přesně platná → beze změny;
 *  2. jinak zpřesnění hran (formats/step-pcurves `refinePcurves`, beze změny – nová p-křivka z průmětu, u mezer nová 3D
 *     křivka a obě p-křivky) – když pak projde, použije se zpřesněná;
 *  3. jinak prvek ⚠ s počtem vadných ploch – nikdy ✓, když přesná kontrola modelu hlásí vadu.
 */
import * as r from "replicad";
import { tr } from "../i18n";
import { exactCheck } from "../check";
import { noteFeatureWarning } from "../feature-notes";
import { refinePcurves } from "../formats/step-pcurves";
import { noteBug } from "../w28hlaseni/quiet";

/** `parts` = volné plochy po prodloužení, `changed[i]` = část i má nové pásy; vrací části (případně zpřesněné) */
export function exactExtendParts(parts: r.AnyShape[], changed: boolean[]): r.AnyShape[] {
  let bad = 0;
  let faces = 0;
  const out = parts.map((p, i) => {
    if (!changed[i]) return p;
    const x = exactCheck(p);
    if (x.valid) return p;
    try {
      const ref = refinePcurves(p, undefined, { tolSkip: 0 });
      if (ref) {
        if (exactCheck(ref.shape).valid) return ref.shape;
        ref.shape.delete();
      }
    } catch (bug0) {
      noteBug(bug0, "surface-extend-check.out");
      /* zpřesnění se nepovedlo – zůstane původní s výstrahou */
    }
    bad += x.badFaces;
    faces += x.faces;
    return p;
  });
  if (bad) noteFeatureWarning(tr("pás prodloužení neprošel přesnou kontrolou platnosti (vadných ploch {0} z {1}) – jiný CAD jej může odmítnout; zkuste návaznost G1, kratší délku nebo jinou hranu", bad, faces));
  return out;
}
