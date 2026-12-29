/** OP28: náčrty prvku, ze kterých nejde udělat těleso, a kde přesně. */
import { newExtFeature } from "../defaults";
import type { CadDoc, Feature } from "../types";
import { chosenEntities, type SketchF } from "./chosen";
import { asSurface, picksOf, sketchRoles } from "./pick";
import { profileSpots, type ProfileState } from "./profile-spots";

export type OpenProfile = ProfileState & { sketch: SketchF; chosen?: string[] };
/** Náčrty prvku, jejichž obrys není v pořádku. */
export function openProfiles(doc: Pick<CadDoc, "features">, f: Feature): OpenProfile[] {
  return sketchRoles(f)
    .filter((r) => r.closed)
    .flatMap((r) => picksOf(f, r.id))
    .flatMap((p) => {
      const sketch = doc.features.find((x): x is SketchF => x.type === "sketch" && x.id === p.sketchId);
      if (!sketch || !chosenEntities(sketch.entities, p.curves).length) return [];
      const st = profileSpots(sketch.entities, p.curves);
      return st.spots.length ? [{ ...st, sketch, chosen: p.curves }] : [];
    });
}

/** Prvek převedený na plochy z téhož náčrtu; zůstane na svém místě v historii. */
export function surfaceOf(doc: CadDoc, f: Feature): Feature | null {
  const s = asSurface(f);
  if (!s) return null;
  const made = newExtFeature(doc, s.ext) as Extract<Feature, { type: "ext" }>;
  return { ...made, id: f.id, data: { ...made.data, ...s.data } };
}
