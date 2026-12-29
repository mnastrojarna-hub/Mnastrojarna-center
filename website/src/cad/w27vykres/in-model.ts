/**
 * Vlna 27 (VM27-08): vazba kóty a značky na místo v 3D modelu a zpět. Vychází z promítání pohledu: souřadnice pohledu jsou
 * (p·x, −p·up) modelu, takže hrana modelu, která se do bodu kóty promítá, se najde i u naimportovaného dílu bez historie.
 * Čisté funkce bez prohlížeče i jádra.
 */
import { isRadialDim, type PlacedView } from "../drawing";
import type { DrawingAnnotation, MeshData, Vec2, Vec3 } from "../types";

export type Place = { view: string; cam: { d: Vec3; x: Vec3 }; pts: Vec2[]; circle?: { c: Vec2; r: number } };
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const upOf = (c: { d: Vec3; x: Vec3 }): Vec3 => [c.d[1] * c.x[2] - c.d[2] * c.x[1], c.d[2] * c.x[0] - c.d[0] * c.x[2], c.d[0] * c.x[1] - c.d[1] * c.x[0]];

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

type Edge = { index: number; pts: Vec3[] };
export function meshEdges(m: Pick<MeshData, "lines" | "edgeGroups">): Edge[] {
  const out: Edge[] = [];
  for (let i = 0; i + 2 < m.edgeGroups.length; i += 3) {
    const [s, n, index] = [m.edgeGroups[i], m.edgeGroups[i + 1], m.edgeGroups[i + 2]];
    const pts: Vec3[] = [];
    for (let k = s; k < s + n; k++) pts.push([m.lines[3 * k], m.lines[3 * k + 1], m.lines[3 * k + 2]]);
    out.push({ index, pts });
  }
  return out;
}
const segDist = (q: Vec2, a: Vec2, b: Vec2) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = dx * dx + dy * dy;
  const t = l > 0 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy);
};
/** jak dobře hrana odpovídá místu: 0 = neodpovídá; jinak hloubka pohledu (větší = blíž k pozorovateli) */
function match(e: Edge, p: Place, up: Vec3, tol: number): { depth: number; whole: boolean } | null {
  const q = e.pts.map((v): Vec2 => [dot(v, p.cam.x), -dot(v, up)]);
  const depth = Math.max(...e.pts.map((v) => dot(v, p.cam.d)));
  if (p.circle) {
    const { c, r } = p.circle;
    return q.length > 2 && q.every((x) => Math.abs(Math.hypot(x[0] - c[0], x[1] - c[1]) - r) <= tol + r * 0.02) ? { depth, whole: true } : null;
  }
  const hits = p.pts.filter((x) => q.some((s, i) => i > 0 && segDist(x, q[i - 1], s) <= tol) || (q.length === 1 && Math.hypot(x[0] - q[0][0], x[1] - q[0][1]) <= tol));
  return hits.length ? { depth, whole: hits.length === p.pts.length } : null;
}
/** hrany modelu, ke kterým kóta / značka patří: hrana přes celou kótu, jinak nejbližší hrana u každého konce */
export function edgesOfPlace(m: Pick<MeshData, "lines" | "edgeGroups">, p: Place, tol = 0.05): number[] {
  const up = upOf(p.cam);
  const all = meshEdges(m).flatMap((e) => {
    const h = match(e, p, up, tol);
    return h ? [{ e, ...h }] : [];
  });
  const top = (l: typeof all) => {
    const d = Math.max(...l.map((x) => x.depth));
    return l.filter((x) => x.depth > d - 0.01).map((x) => x.e.index);
  };
  const whole = all.filter((x) => x.whole && !flat(x.e, p, up, tol));
  if (whole.length) return p.circle ? top(whole) : top(whole).slice(0, 1);
  const out = new Set<number>();
  for (const q of p.pts) {
    const l = all.filter((x) => match(x.e, { ...p, pts: [q], circle: undefined }, up, tol));
    if (l.length) out.add(top(l)[0]);
  }
  return [...out];
}
/** hrana kolmá k papíru (promítá se do bodu) – jako „celá kóta“ se nebere */
const flat = (e: Edge, p: Place, up: Vec3, tol: number) => !p.circle && e.pts.every((v) => Math.hypot(dot(v, p.cam.x) - dot(e.pts[0], p.cam.x), dot(v, up) - dot(e.pts[0], up)) <= tol);

/** hrany, jejichž body leží na plochách `faces` (vrcholy sítě plochy) */
export function edgesOfFaces(m: MeshData, faces: readonly number[]): number[] {
  const want = new Set(faces);
  const key = (x: number, y: number, z: number) => `${Math.round(x * 1e3)},${Math.round(y * 1e3)},${Math.round(z * 1e3)}`;
  const set = new Set<string>();
  for (let i = 0; i + 2 < m.faceGroups.length; i += 3) {
    if (!want.has(m.faceGroups[i + 2])) continue;
    for (let k = m.faceGroups[i]; k < m.faceGroups[i] + m.faceGroups[i + 1]; k++) {
      const v = 3 * m.triangles[k];
      set.add(key(m.vertices[v], m.vertices[v + 1], m.vertices[v + 2]));
    }
  }
  return meshEdges(m).filter((e) => e.pts.length > 1 && e.pts.every((p) => set.has(key(p[0], p[1], p[2])))).map((e) => e.index);
}
/** kóty a značky listu, které patří k vybraným hranám modelu */
export function annsOfEdges(m: Pick<MeshData, "lines" | "edgeGroups">, edges: readonly number[], views: readonly PlacedView[], anns: readonly DrawingAnnotation[]): string[] {
  const want = new Set(edges);
  return anns.filter((a) => {
    const p = placeOf(a, views);
    return !!p && edgesOfPlace(m, p).some((i) => want.has(i));
  }).map((a) => a.id);
}
