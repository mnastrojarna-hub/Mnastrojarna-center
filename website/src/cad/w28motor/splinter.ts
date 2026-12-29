/**
 * ST28-20: řez někdy odštípne z dílu drobný úlomek, který zůstane viset ve vzduchu. Díl je pak „5 těles, platná“ a vypadá
 * v pořádku, ale na stroji takový kousek nevznikne a ve STEPu i kusovníku straší. Varuje se u řezu, po kterém těles přibylo.
 *
 * Samostatná tělesa, která si člověk založil (nové těleso, import, pole), úlomky nejsou – hlídá se jen úbytek materiálu.
 */
import * as r from "replicad";
import { volumeOf } from "./spline-mass";
import { tr } from "../i18n";
import type { Feature, FeatureStatus, Vec3 } from "../types";

type Shape = r.Shape3D;
/** úlomek = kousek menší než tento podíl největšího tělesa */
const SHARE = 0.01;
/** víc kousků je záměr (text, mřížka, import), ne úlomky po řezu */
const MAX_SOLIDS = 40;

const fmt = (v: number) => (v >= 100 ? v.toFixed(0) : v.toFixed(v >= 1 ? 1 : 3)).replace(".", ",");
const cuts = (f: Feature) => f.type === "hole" || (f as { mode?: string }).mode === "cut";

export function flagSplinters(body: Shape | null, solidsOf: (s: Shape) => Shape[], features: readonly Feature[], status: FeatureStatus[]): FeatureStatus[] {
  if (!body) return status;
  // řez, po kterém přibylo těles (poslední takový: po něm už úlomky v dílu jsou všechny)
  let at = -1;
  let before = 0;
  features.forEach((f, i) => {
    const n = status[i]?.body?.solids;
    if (n === undefined || !status[i].ok || status[i].suppressed) return;
    if (before > 0 && n > before && cuts(f)) at = i;
    before = n;
  });
  if (at < 0) return status;
  const solids = solidsOf(body);
  if (solids.length < 2 || solids.length > MAX_SOLIDS) return status;
  const vol = solids.map((s) => Math.abs(volumeOf(s)));
  const max = Math.max(...vol);
  const small = solids.map((s, i) => ({ s, v: vol[i] })).filter((x) => x.v < SHARE * max).sort((a, b) => b.v - a.v);
  if (!small.length) return status;
  const [lo, hi] = small[0].s.boundingBox.bounds as [Vec3, Vec3];
  const mid = lo.map((v, k) => fmt((v + hi[k]) / 2)).join("; ");
  const text = tr("řez oddělil z dílu drobné úlomky: {0} (největší {1} mm³ u bodu [{2}]) – ve skutečnosti odpadnou; zvětši řez, aby je vzal celé, nebo je odeber", small.length, fmt(small[0].v), mid);
  return status.map((s, i) => (i === at ? { ...s, warning: s.warning ? `${s.warning} · ${text}` : text } : s));
}
