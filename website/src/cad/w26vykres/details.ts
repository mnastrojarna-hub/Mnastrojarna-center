/**
 * Vlna 26 (V26-02, N19-16): automatické detaily – prvek, jehož délková kóta se v měřítku pohledu nevejde mezi šipky
 * (zápich, drážka, malé osazení), dostane detail ve větším normalizovaném měřítku a kóta se přesune do něj.
 *
 * Celkový rozměr dílu (tloušťka plechu, výška podložky) detail nepotřebuje – kóta s vnějšími šipkami je obvyklá.
 */
import { makeManualDim, viewToAgent } from "../drawing-marks";
import { dimTextSize } from "../w27vykres/dim-look";
import { dimLabel, nextDetailLabel, STANDARD_SCALES, type DetailView, type DrawingOptions, type DrawingResult, type PlacedView } from "../drawing";
import type { PartGeom } from "../drawing-dims-geom";
import { uid, type DrawingAnnotation, type Vec2 } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

/** délka kóty na listu, pod kterou se text ani šipky nevejdou mezi pomocné čáry [mm listu] */
export const TIGHT_MM = 4.5;
/** nejvíc detailů na listu */
const MAX_DETAILS = 3;

type LinAnn = Extract<DrawingAnnotation, { type: "dim"; a: Vec2; b: Vec2; kind: "aligned" | "horizontal" | "vertical" }>;
type Tight = { anns: LinAnn[]; view: string; c: Vec2; r: number; min: number };
const r2 = (x: number) => Math.round(x * 100) / 100;

const isLin = (a: DrawingAnnotation): a is LinAnn => a.type === "dim" && (a.kind === "horizontal" || a.kind === "vertical") && "a" in a;
const len = (a: LinAnn) => Math.abs(a.kind === "horizontal" ? a.a[0] - a.b[0] : a.a[1] - a.b[1]);

/** prochází kruhem detailu viditelná geometrie pohledu? */
const touches = (v: PlacedView, c: Vec2, r: number): boolean =>
  (v.ents ?? []).some((e) => {
    if (e.hidden) return false;
    if (e.t === "arc") return Math.abs(Math.hypot(e.c[0] - c[0], e.c[1] - c[1]) - e.r) < r;
    const d: Vec2 = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
    const t = Math.max(0, Math.min(1, ((c[0] - e.a[0]) * d[0] + (c[1] - e.a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1)));
    return Math.hypot(e.a[0] + d[0] * t - c[0], e.a[1] + d[1] * t - c[1]) < r;
  });

/** shluky těsných kót na listu (největší užitek první) */
export function tightDims(res: Pick<DrawingResult, "views">, anns: readonly DrawingAnnotation[], g: PartGeom): Tight[] {
  const out: Tight[] = [];
  const size = Math.max(...g.bbox[1].map((v, i) => v - g.bbox[0][i]));
  for (const a of anns) {
    if (!isLin(a) || !(a.auto || a.filled)) continue;
    const v = res.views.find((x) => x.key === a.view);
    const L = len(a);
    if (!v || L < 1e-3 || L * v.s >= TIGHT_MM) continue;
    const k = a.kind === "horizontal" ? 0 : 1;
    if (Math.abs(L - (k ? v.h : v.w)) < 1e-3) continue;
    // hloubka prvku: vnější válec stejné délky (dno zápichu) proti sousednímu osazení, jinak odhad z délky
    const cyl = g.cyls.find((c) => c.ext && Math.abs(c.t1 - c.t0 - L) < 1e-3);
    const near = cyl ? g.cyls.filter((c) => c.ext && c !== cyl && (Math.abs(c.t1 - cyl.t0) < 1e-3 || Math.abs(c.t0 - cyl.t1) < 1e-3)).map((c) => Math.abs(c.r - cyl.r)) : [];
    const depth = near.length ? Math.min(...near.filter((d) => d > 1e-3), size) : L;
    const c: Vec2 = [(a.a[0] + a.b[0]) / 2, (a.a[1] + a.b[1]) / 2];
    // rotační díl: kóta téhož zápichu smí vycházet z horní i spodní površky – shluk se tvoří na jedné straně osy
    const o = 1 - k;
    const mid = o ? v.y0 + v.h / 2 : v.x0 + v.w / 2;
    const turned = g.cyls.some((q) => q.ext && Math.abs(2 * q.r - (o ? v.h : v.w)) < 1e-3);
    const side = turned ? out.find((q) => q.view === a.view && (q.c[o] - mid) * (c[o] - mid) < 0 && Math.abs(q.c[k] - c[k]) < 3 * (q.min + L)) : undefined;
    if (side) c[o] = 2 * mid - c[o];
    const r = Math.min(Math.max(1.5 * L, depth * 1.6, 1) + 0.6 * L + 0.5, size / 4);
    // KT28-10: kóta mezi hranami daleko od sebe (stěna 3 mm, body 60 mm od sebe) se do kruhu detailu nevejde – zůstala by
    // v pohledu a detail bez jediné kóty; stejně tak místo, kde v kruhu není geometrie
    if (!turned && Math.abs(a.a[o] - a.b[o]) > 1.6 * r) continue;
    if (v.ents && !touches(v, c, r * 0.8)) continue;
    const hit = out.find((q) => q.view === a.view && Math.hypot(q.c[0] - c[0], q.c[1] - c[1]) < q.r + r && q.min < 4 * L && L < 4 * q.min);
    if (hit) {
      const d = Math.hypot(hit.c[0] - c[0], hit.c[1] - c[1]);
      const nr = Math.max(hit.r, r, (hit.r + r + d) / 2);
      if (d > 1e-6 && nr > hit.r) hit.c = [hit.c[0] + ((c[0] - hit.c[0]) * (nr - hit.r)) / d, hit.c[1] + ((c[1] - hit.c[1]) * (nr - hit.r)) / d];
      hit.r = nr;
      hit.min = Math.min(hit.min, L);
      hit.anns.push(a);
    } else out.push({ anns: [a], view: a.view, c, r, min: L });
  }
  return out.sort((a, b) => a.min - b.min).slice(0, MAX_DETAILS);
}

/** detaily pro těsné kóty (měřítko: nejmenší normalizované ≥ 2× měřítko pohledu, ve kterém se kóta vejde) */
export function planDetails(res: Pick<DrawingResult, "views" | "scaleValue">, o: DrawingOptions, anns: readonly DrawingAnnotation[], g: PartGeom): { details: DetailView[]; moves: { label: string; anns: LinAnn[] }[] } {
  const details = [...(o.details ?? [])];
  const moves: { label: string; anns: LinAnn[] }[] = [];
  for (const t of tightDims(res, anns, g)) {
    const scale = [...STANDARD_SCALES].reverse().find((k) => k >= 2 * res.scaleValue - 1e-9 && t.min * k >= TIGHT_MM);
    if (!scale || 2 * t.r * scale > 80) continue;
    const label = nextDetailLabel({ ...o, details });
    details.push({ id: uid(), label, view: t.view, cx: r2(t.c[0]), cy: r2(t.c[1]), r: r2(Math.max(Math.round(t.r * 100) / 100, Math.min(9 / scale, t.r * 3))), scale, auto: true });
    moves.push({ label, anns: t.anns });
  }
  return { details, moves };
}

/** kóty přesunuté do detailů: nové poznámky a klíče vygenerovaných kót, které se už negenerují */
export function moveDims(res: DrawingResult, o: DrawingOptions, anns: readonly DrawingAnnotation[], moves: { label: string; anns: LinAnn[] }[]): { anns: DrawingAnnotation[]; off: string[] } {
  let out = [...anns];
  const off: string[] = [];
  for (const m of moves) {
    const at = res.details?.find((d) => d.label === m.label);
    if (!at) continue;
    // vodorovné kóty pod kruhem (nad ním je nadpis), svislé vlevo; krátké řetězové kóty každá ve své řadě
    const row = { horizontal: 0, vertical: 0 };
    for (const a of [...m.anns].sort((p, q) => len(p) - len(q))) {
      try {
        // bod na druhé površce rotačního dílu se zrcadlí do kruhu detailu
        const dv = o.details?.find((d) => d.label === m.label);
        const v = res.views.find((x) => x.key === a.view);
        const k = a.kind === "horizontal" ? 1 : 0;
        const inC = (p: Vec2) => {
          if (!dv || !v || Math.hypot(p[0] - dv.cx, p[1] - dv.cy) <= dv.r) return p;
          const q: Vec2 = [...p];
          q[k] = 2 * (k ? v.y0 + v.h / 2 : v.x0 + v.w / 2) - p[k];
          return Math.hypot(q[0] - dv.cx, q[1] - dv.cy) <= dv.r ? q : p;
        };
        const { ann } = makeManualDim(res, o, { kind: a.kind as "horizontal" | "vertical", view: `detail:${m.label}` as "front", p1: viewToAgent(inC(a.a)), p2: viewToAgent(inC(a.b)) });
        if ("a" in ann && (ann.kind === "horizontal" || ann.kind === "vertical")) {
          const n = row[ann.kind]++;
          const line = ann.kind === "horizontal" ? at.y + at.h + 6 + 7 * n - ann.a[1] : at.x - 6 - 7 * n - ann.a[0];
          ann.offset = r2(line);
          // text delší než kóta („1,3 × Ø23,8“) za šipku na prodlouženou kótovací čáru (ISO 129-1), ne přes vynášecí čáry
          const span = len(a) * (at.scale ?? 1);
          const w = dimLabel({ kind: a.kind, prefix: a.prefix, suffix: a.suffix, tolerance: a.tolerance }, len(a)).length * dimTextSize() * 0.58;
          if (w > span - 6 && a.suffix) ann.jog = r2(span / 2 + 4 + w / 2);
        }
        const keep = { ...ann, ...(a.tolerance ? { tolerance: a.tolerance } : {}), ...(a.suffix && a.prefix !== "(" ? { suffix: a.suffix } : {}), filled: true, by: "agent" } as DrawingAnnotation;
        out = out.map((x) => (x.id === a.id ? keep : x));
        if (a.auto) off.push(a.auto);
      } catch (bug0) {
        noteBug(bug0, "details.moveDims");
        /* bod mimo kruh detailu – kóta zůstane v pohledu */
      }
    }
  }
  return { anns: out, off };
}
