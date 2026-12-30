/**
 * Vlna 27 (VM27-08): vazba kóty a značky na místo v 3D modelu a zpět. Vychází z promítání pohledu: souřadnice pohledu jsou
 * (p·x, −p·up) modelu, takže hrana modelu, která se do bodu kóty promítá, se najde i u naimportovaného dílu bez historie.
 * Čisté funkce bez prohlížeče i jádra.
 */
import { isRadialDim, type PlacedView } from "../drawing";
import type { DrawingAnnotation, MeshData, Vec2 } from "../types";
import { edgesOfFaces, edgesOfPlace, meshEdges, upOf, type Place } from "../w28start/model-edges";

export { edgesOfFaces, edgesOfPlace, meshEdges, upOf, type Place };

/** místa, ke kterým kóta nebo značka patří [souřadnice pohledu]; null = leží jen na listu */
export function placeOf(a: DrawingAnnotation, views: readonly PlacedView[]): Place | null {
  const v = views.find((x) => x.key === a.view);
  if (!v?.cam) return null;
  const base = { view: v.key, cam: v.cam };
  switch (a.type) {
    case "dim":
      if (isRadialDim(a)) return { ...base, pts: [a.c], circle: { c: a.c, r: a.r } };
      return { ...base, pts: a.kind === "angle" ? [a.a, a.b, a.a2, a.b2] : [a.a, a.b] };
    case "arclen":
      return { ...base, pts: [a.c], circle: { c: a.c, r: a.r } };
    case "callout":
      return { ...base, pts: [a.tip], ...(a.circle ? { circle: a.circle } : {}) };
    case "note":
    case "gdt":
      return a.leader ? { ...base, pts: [a.leader] } : { ...base, pts: [a.at] };
    case "roughness":
      return { ...base, pts: [a.leader ?? a.at] };
    case "datum":
      return { ...base, pts: [a.at] };
    default:
      return null;
  }
}

/** přímka v modelu, na které místo leží: dvě známé souřadnice, třetí (hloubka pohledu) chybí – pro textový výpis */
export function modelCoords(p: Place): string {
  const up = upOf(p.cam);
  const q = p.pts.length === 2 && !p.circle ? ([(p.pts[0][0] + p.pts[1][0]) / 2, (p.pts[0][1] + p.pts[1][1]) / 2] as Vec2) : p.pts[0];
  const at = [0, 1, 2].map((k) => q[0] * p.cam.x[k] - q[1] * up[k]);
  return ["X", "Y", "Z"].filter((_, k) => Math.abs(p.cam.d[k]) < 1e-6).map((n) => `${n} ${String(Math.round(at["XYZ".indexOf(n)] * 100) / 100 || 0).replace(".", ",")}`).join(" ");
}

/** kóty a značky listu, které patří k vybraným hranám modelu */
export function annsOfEdges(m: Pick<MeshData, "lines" | "edgeGroups">, edges: readonly number[], views: readonly PlacedView[], anns: readonly DrawingAnnotation[]): string[] {
  const want = new Set(edges);
  return anns.filter((a) => {
    const p = placeOf(a, views);
    return !!p && edgesOfPlace(m, p).some((i) => want.has(i));
  }).map((a) => a.id);
}
