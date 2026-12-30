/**
 * Vlna 26 (V26-05): navržená drsnost lícovaných průměrů – značka na kótě s tolerancí, která drsnost ještě nemá.
 * Obecná drsnost je v razítku (R9a); značku dostane jen plocha, kde tolerance žádá hladší povrch. Hodnota je návrh („?“).
 */
import type { DrawingAnnotation, Vec2, Vec3 } from "../types";
import type { DrawingOptions, DrawingResult } from "../drawing";
import { annToSheet, sheetToAnn, annotationGeometry, boxHitsSegs, textBox, withAnnotations } from "../drawing";
import { dimValue, makeMark, shortId } from "../drawing-marks";
import { textBox as realBox } from "../drawing-symbols";
import { sheetOverlaps } from "../drawing-overlaps";
import { allElementOverlaps } from "../w25pravda18/overlap-all";
import type { DimCompleteResult } from "../dim-complete";
import { tightAtFrame } from "./frame-gap";
import { freeSpot, occupancy } from "./free";
import { planeEdges, type PlaneNeed } from "./plane-surface";
import { raForTol, raText, toleratedDia } from "./proposals";

export type SurfaceNeed = { ann: number; d: number; ra: number };

/** kóty a popisy, jejichž tolerance žádá vlastní drsnost (každý průměr jednou) */
export function surfaceNeeds(res: DrawingResult, anns: readonly DrawingAnnotation[]): SurfaceNeed[] {
  const out: SurfaceNeed[] = [];
  anns.forEach((a, i) => {
    const t = toleratedDia(a, a.type === "dim" ? dimValue(res.views, a) : undefined);
    const ra = t && raForTol(t.tol, t.d);
    if (t && ra && !out.some((x) => Math.abs(x.d - t.d) < 1e-6)) out.push({ ann: i, d: t.d, ra });
  });
  return out;
}

/**
 * Značka přímo na ploše (ISO 1302): u díry na spodní stěně v řezu (značka stojí v dutině), u čepu na horním obrysu; kóta
 * měřená vodorovně = svislá plocha, značka otočená. Vrací první místo bez překryvu od středu plochy, jinak null.
 */
export function onSurface(res: DrawingResult, anns: readonly DrawingAnnotation[], i: number, ra: string, a: DrawingAnnotation = anns[i]): DrawingAnnotation | null {
  if (a.type !== "dim" || (a.kind !== "vertical" && a.kind !== "horizontal")) return null;
  const v = res.views.find((x) => x.key === a.view);
  if (!v?.ents || v.brk?.length) return null;
  const t = toleratedDia(a, dimValue(res.views, a));
  const hole = !!t && t.tol.kind === "fit" && /^[A-Z]/.test(t.tol.code);
  const k = a.kind === "vertical" ? 1 : 0;
  // y dolů: spodní stěna díry = větší souřadnice, horní obrys čepu = menší; svislá plocha: pravá stěna díry, levý obrys čepu
  const edge = hole ? Math.max(a.a[k], a.b[k]) : Math.min(a.a[k], a.b[k]);
  const lines = v.ents.flatMap((e) => (e.t === "line" && !e.hidden && Math.abs(e.a[k] - edge) < 1e-3 && Math.abs(e.b[k] - edge) < 1e-3 ? [[Math.min(e.a[1 - k], e.b[1 - k]), Math.max(e.a[1 - k], e.b[1 - k])]] : []));
  const now = withAnnotations(res, [...anns]);
  const segs = now.polys.filter((p) => p.layer !== "hatch" && p.layer !== "center" && !p.fill && !p.img).flatMap((p) => p.pts.slice(1).map((q, j): [Vec2, Vec2] => [p.pts[j], q]));
  const texts = now.texts.map((x) => textBox(x));
  const base = sheetOverlaps(now).total;
  const cands = lines.flatMap(([lo, hi]) => {
    const m = (lo + hi) / 2;
    const out: number[] = [];
    for (let d = 0; d * v.s <= ((hi - lo) / 2) * v.s - 1; d += 2 / v.s) out.push(m - d, m + d);
    return out.map((q) => ({ q, d: Math.abs(q - m), L: hi - lo }));
  }).sort((x, y) => y.L - x.L || x.d - y.d);
  for (const c of cands) {
    const at: Vec2 = k === 1 ? [c.q, edge] : [edge, c.q];
    const s = annToSheet([v], a.view, at);
    const b: [number, number, number, number] = k === 1 ? [s[0] - 3.4, s[1] - 10.6, s[0] + 18.4, s[1] - 0.4] : [s[0] - 10.6, s[1] - 18.4, s[0] - 0.4, s[1] + 3.4];
    if (boxHitsSegs(b, segs) || texts.some((q) => q[0] < b[2] && b[0] < q[2] && q[1] < b[3] && b[1] < q[3])) continue;
    const ann = { id: `${a.id}-ra`, view: a.view, type: "roughness", at, ra, ...(k === 0 ? { rot: -90 } : {}) } as DrawingAnnotation;
    if (sheetOverlaps(withAnnotations(res, [...anns, ann])).total <= base) return ann;
  }
  return null;
}

/** Značka vedle dílu s odkazem, jehož šipka končí přímo na ploše (čep nebo díra, horní i spodní obrys) – když se na plochu sama nevejde. `cross` = smí přejít tenkou vynášecí čáru, `out` = strana, ze které odkaz musí přijít (−1 shora / zleva, 1 zdola / zprava). */
function leadSurface(res: DrawingResult, anns: readonly DrawingAnnotation[], i: number, ra: string, cross = false, a: DrawingAnnotation = anns[i], out = 0): DrawingAnnotation | null {
  if (a.type !== "dim" || (a.kind !== "vertical" && a.kind !== "horizontal")) return null;
  const v = res.views.find((x) => x.key === a.view);
  if (!v?.ents || v.brk?.length) return null;
  const k = a.kind === "vertical" ? 1 : 0;
  const now = withAnnotations(res, [...anns]);
  const base = sheetOverlaps(now).total;
  const occ = occupancy(now, 0.5);
  const cands: { ann: DrawingAnnotation; L: number }[] = [];
  for (const edge of [Math.min(a.a[k], a.b[k]), Math.max(a.a[k], a.b[k])])
    for (const e of v.ents) {
      if (e.t !== "line" || e.hidden || Math.abs(e.a[k] - edge) > 1e-3 || Math.abs(e.b[k] - edge) > 1e-3 || Math.abs(e.a[1 - k] - e.b[1 - k]) * v.s < 3) continue;
      for (const f of [0.5, 0.3, 0.7]) {
        const c = e.a[1 - k] + (e.b[1 - k] - e.a[1 - k]) * f;
        const tip: Vec2 = k === 1 ? [c, edge] : [edge, c];
        const s = annToSheet([v], a.view, tip);
        for (const far of out ? [14, 24, 34] : [0]) {
          const spot = freeSpot(occ, BOX.w, BOX.h, k === 1 ? [s[0], s[1] + far * out] : [s[0] + (far + (out < 0 ? 10 : 0)) * out, s[1]]);
          if (!spot) continue;
          const at: Vec2 = [spot[0] + BOX.l, spot[1] + BOX.t];
          const ann = { id: `${a.id}-ra`, view: a.view, type: "roughness", at: sheetToAnn(v, at), leader: tip, ra } as DrawingAnnotation;
          if (out) {
            // rovina: odkaz (od konce praporku ke hrotu) přichází z vnější strany materiálu a ne podél plochy
            const l = annotationGeometry(res, [ann]).polys.filter((p) => !p.fill).pop()?.pts;
            const from = l?.length === 2 ? (Math.hypot(l[0][0] - s[0], l[0][1] - s[1]) > Math.hypot(l[1][0] - s[0], l[1][1] - s[1]) ? l[0] : l[1]) : null;
            if (!from || (from[k] - s[k]) * out < 0.35 * Math.hypot(from[0] - s[0], from[1] - s[1])) continue;
          }
          cands.push({ ann, L: Math.hypot(at[0] - s[0], at[1] - s[1]) });
        }
      }
    }
  const lines = allElementOverlaps(now, true).length;
  const clear = (q: DrawingAnnotation) => cross || allElementOverlaps(withAnnotations(res, [...anns, q]), true).length <= lines;
  return cands.sort((x, y) => x.L - y.L).find((q) => q.L > 9 && q.L < 45 && !leaderCrosses(res, q.ann) && clear(q.ann) && !leaderOnText(res, now, q.ann) && sheetOverlaps(withAnnotations(res, [...anns, q.ann])).total <= base)?.ann ?? null;
}

/**
 * Značka u kóty průměru (ISO 1302: požadavek smí stát u rozměru s tolerancí): hrot na kótovací čáře za textem kóty, u svislé
 * kóty otočená. Použije se, když plochu z obou stran uzavírají vynášecí čáry jiných kót.
 */
function onDimLine(res: DrawingResult, anns: readonly DrawingAnnotation[], i: number, ra: string): DrawingAnnotation | null {
  const a = anns[i];
  const v = res.views.find((x) => x.key === a.view);
  if (a.type !== "dim" || (a.kind !== "vertical" && a.kind !== "horizontal") || !v || v.brk?.length) return null;
  const k = a.kind === "vertical" ? 1 : 0; // směr kótovací čáry
  const own = annotationGeometry(res, [a]).polys.filter((p) => !p.fill && p.pts.length === 2 && Math.abs(p.pts[0][1 - k] - p.pts[1][1 - k]) < 0.01);
  const line = [...own].sort((p, q) => Math.abs(q.pts[0][k] - q.pts[1][k]) - Math.abs(p.pts[0][k] - p.pts[1][k]))[0];
  if (!line) return null;
  const c = line.pts[0][1 - k];
  const ends = own.filter((p) => Math.abs(p.pts[0][1 - k] - c) < 0.01).flatMap((p) => p.pts.map((q) => q[k]));
  const now = withAnnotations(res, [...anns]);
  const base = sheetOverlaps(now).total;
  const segs = now.polys.filter((p) => p.layer !== "hatch" && !p.fill && !p.img).flatMap((p) => p.pts.slice(1).map((q, j): [Vec2, Vec2] => [p.pts[j], q])).filter(([p, q]) => !(Math.abs(p[1 - k] - c) < 0.02 && Math.abs(q[1 - k] - c) < 0.02));
  const texts = now.texts.map((x) => textBox(x));
  for (const e of k === 1 ? [Math.min(...ends), Math.max(...ends)] : [Math.max(...ends), Math.min(...ends)]) {
    const s: Vec2 = k === 1 ? [c, e] : [e, c];
    const b: [number, number, number, number] = k === 1 ? [s[0] - 10.6, s[1] - 18.4, s[0] - 0.4, s[1] + 3.4] : [s[0] - 3.4, s[1] - 10.6, s[0] + 18.4, s[1] - 0.4];
    if (boxHitsSegs(b, segs) || texts.some((q) => q[0] < b[2] && b[0] < q[2] && q[1] < b[3] && b[1] < q[3])) continue;
    const ann = { id: `${a.id}-ra`, view: a.view, type: "roughness", at: sheetToAnn(v, s), ra, ...(k === 1 ? { rot: -90 } : {}) } as DrawingAnnotation;
    const r = withAnnotations(res, [...anns, ann]);
    if (sheetOverlaps(r).total <= base && tightAtFrame(r).length <= tightAtFrame(now).length) return ann;
  }
  // za textem kóty není místo: značka vedle s odkazem na konec kótovací čáry
  const cands: { ann: DrawingAnnotation; L: number }[] = [];
  for (const e of [Math.min(...ends), Math.max(...ends)]) {
    const s: Vec2 = k === 1 ? [c, e] : [e, c];
    const taken: Vec2[][] = [];
    for (let j = 0; j < 8; j++) {
      const spot = freeSpot(occupancy({ ...now, polys: [...now.polys, ...taken.map((pts) => ({ layer: "thin" as const, pts }))] }, 0.5), BOX.w, BOX.h, s);
      if (!spot) break;
      const at: Vec2 = [spot[0] + BOX.l, spot[1] + BOX.t];
      const near = at[0] >= s[0] ? at[0] - 4 : at[0] + 8;
      const L = Math.hypot(near - s[0], at[1] - s[1]);
      if (L > 6 && L < 45) cands.push({ ann: { id: `${a.id}-ra`, view: a.view, type: "roughness", at: sheetToAnn(v, at), leader: sheetToAnn(v, s), ra } as DrawingAnnotation, L });
      const m: Vec2 = [spot[0] + BOX.w / 2, spot[1] + BOX.h / 2];
      taken.push([m, [m[0] + 1, m[1]]]);
    }
  }
  const lines = allElementOverlaps(now, true).length;
  return cands.sort((x, y) => x.L - y.L).find((q) => !leaderCrosses(res, q.ann) && allElementOverlaps(withAnnotations(res, [...anns, q.ann]), true).length <= lines && !leaderOnText(res, now, q.ann) && sheetOverlaps(withAnnotations(res, [...anns, q.ann])).total <= base)?.ann ?? null;
}

const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** díra popsaná odkazem v půdorysu → její stěny v řezu jako kóta průměru (jen pro umístění značky; na list se nekreslí) */
function calloutInSection(res: DrawingResult, a: Extract<DrawingAnnotation, { type: "callout" }>, d: number, code: string): DrawingAnnotation | null {
  const v = res.views.find((x) => x.key === a.view);
  const ring = v?.ents?.find((e) => e.t === "arc" && Math.abs(2 * e.r - d) < 1e-2 && Math.abs(Math.hypot(a.tip[0] - e.c[0], a.tip[1] - e.c[1]) - e.r) < 0.05 * d);
  if (!v?.cam || ring?.t !== "arc") return null;
  /** osy pohledu v modelu: x doprava, y dolů */
  const axes = (c: { d: Vec3; x: Vec3 }): [Vec3, Vec3] => [c.x, cross3(c.d, c.x).map((q) => -q) as Vec3];
  const [X, Y] = axes(v.cam);
  const P: Vec3 = [0, 1, 2].map((k) => ring.c[0] * X[k] + ring.c[1] * Y[k]) as Vec3;
  for (const s of res.views) {
    if (!s.cam || !(s.sec || s.key === "section" || s.key.startsWith("cut:"))) continue;
    const ax = axes(s.cam);
    for (const k of [0, 1] as const) {
      if (Math.abs(dot3(ax[k], v.cam.d)) > 1e-4) continue;
      const c = dot3(P, ax[k]);
      const wall = (x: number) => (s.ents ?? []).find((e) => e.t === "line" && !e.hidden && Math.abs(e.a[k] - x) < 1e-2 && Math.abs(e.b[k] - x) < 1e-2);
      const w = wall(c - d / 2);
      if (!w || w.t !== "line" || !wall(c + d / 2)) continue;
      const at = (x: number): Vec2 => (k === 0 ? [x, w.a[1]] : [w.a[0], x]);
      const edge = (x: number) => { const l = wall(x)!; return l.t === "line" ? l.a[k] : x; };
      return { id: a.id, type: "dim", view: s.key, kind: k === 0 ? "horizontal" : "vertical", a: at(edge(c - d / 2)), b: at(edge(c + d / 2)), offset: 8, prefix: "Ø", tolerance: { kind: "fit", code } } as DrawingAnnotation;
    }
  }
  return null;
}

/** značka drsnosti díry s popisem: na stěně díry v řezu, jinak u police popisu (na jejím volném konci, nebo vedle s odkazem) */
function onCallout(res: DrawingResult, anns: readonly DrawingAnnotation[], i: number, d: number, ra: string): DrawingAnnotation | null {
  const a = anns[i];
  if (a.type !== "callout") return null;
  const code = toleratedDia(a, undefined)?.tol;
  const cut = code?.kind === "fit" ? calloutInSection(res, a, d, code.code) : null;
  const wall = cut && (onSurface(res, anns, i, ra, cut) ?? leadSurface(res, anns, i, ra, false, cut));
  if (wall) return wall;
  const v = res.views.find((x) => x.key === a.view);
  const shelf = annotationGeometry(res, [a]).polys.find((p) => !p.fill && p.layer === "dim" && p.pts.length === 3)?.pts;
  if (!v || !shelf) return null;
  const s = shelf[2];
  const now = withAnnotations(res, [...anns]);
  const base = sheetOverlaps(now).total;
  const lines = allElementOverlaps(now, true).length;
  const tight = tightAtFrame(now).length;
  const ok = (q: DrawingAnnotation, cross = false) => {
    if (leaderCrosses(res, q) || leaderOnText(res, now, q)) return false;
    const r = withAnnotations(res, [...anns, q]);
    return sheetOverlaps(r).total <= base && (cross || allElementOverlaps(r, true).length <= lines) && tightAtFrame(r).length <= tight;
  };
  if (s[0] > shelf[1][0]) {
    // police vpravo: hrot na jejím konci, značka stojí za textem
    const q = { id: `${a.id}-ra`, view: a.view, type: "roughness", at: sheetToAnn(v, [s[0], s[1]]), ra } as DrawingAnnotation;
    const segs = [...res.polys, ...now.polys].filter((p) => p.layer !== "hatch" && !p.fill && !p.img).flatMap((p) => p.pts.slice(1).map((e, j): [Vec2, Vec2] => [p.pts[j], e]));
    if (!boxHitsSegs([s[0] - 3.4, s[1] - 10.6, s[0] + 18.4, s[1] - 0.4], segs) && ok(q)) return q;
  }
  // vedle police s odkazem: nejbližší místo bez čar a textů, i uvnitř obrysu dílu (popis díry tam stojí taky)
  // jen čáry a texty v dosahu hledání (−44 … +32 a rámeček značky)
  const reach = ([p, q]: [Vec2, Vec2]) => Math.max(p[0], q[0]) > s[0] - 60 && Math.min(p[0], q[0]) < s[0] + 60 && Math.max(p[1], q[1]) > s[1] - 60 && Math.min(p[1], q[1]) < s[1] + 60;
  const all = now.polys.filter((p) => p.layer !== "hatch" && !p.img).flatMap((p) => p.pts.slice(1).map((e, j): [Vec2, Vec2] => [p.pts[j], e])).filter(reach);
  const texts = now.texts.map((x) => textBox(x)).filter((q) => reach([[q[0], q[1]], [q[2], q[3]]]));
  const free = (b: [number, number, number, number]) => !boxHitsSegs(b, all) && !texts.some((q) => q[0] < b[2] && b[0] < q[2] && q[1] < b[3] && b[1] < q[3]);
  const cands: { ann: DrawingAnnotation; L: number }[] = [];
  for (let dx = -44; dx <= 32; dx += 2)
    for (let dy = -30; dy <= 30; dy += 2) {
      const at: Vec2 = [s[0] + dx, s[1] + dy];
      const L = Math.hypot((dx >= 0 ? dx - 4 : dx + 8), dy);
      if (L < 5 || L > 34 || Math.abs(dy) < 2 || !free([at[0] - 5, at[1] - 11, at[0] + 20, at[1] + 1.5])) continue;
      cands.push({ ann: { id: `${a.id}-ra`, view: a.view, type: "roughness", at: sheetToAnn(v, at), leader: sheetToAnn(v, s), ra } as DrawingAnnotation, L });
    }
  // odkaz těsně podél police (zpátky pod vlastním popisem) až když jiné místo není
  const along = (q: { at: DrawingAnnotation }) => {
    const [x, y] = [annToSheet([v], a.view, (q.at as { at: Vec2 }).at)[0] - s[0], annToSheet([v], a.view, (q.at as { at: Vec2 }).at)[1] - s[1]];
    return x * (shelf[1][0] - s[0]) > 0 && Math.abs(y) < 0.35 * Math.abs(x);
  };
  const sorted = cands.sort((x, y) => x.L - y.L);
  const near = [...sorted.filter((q) => !along({ at: q.ann })).slice(0, 60), ...sorted.filter((q) => along({ at: q.ann })).slice(0, 60)];
  // odkaz smí napříč přejít tenkou vynášecí čáru, jen když jiné místo není
  return (near.find((q) => ok(q.ann)) ?? near.find((q) => ok(q.ann, true)))?.ann ?? null;
}

/** odkaz značky nesmí jít přes text (ani se ho dotknout) */
function leaderOnText(res: DrawingResult, now: DrawingResult, ann: DrawingAnnotation): boolean {
  const g = annotationGeometry(res, [ann]).polys.filter((p) => !p.fill);
  const l = g[g.length - 1]?.pts;
  if (!l || l.length !== 2) return false;
  return now.texts.some((t) => {
    const b = realBox(t); // skutečná šířka písma – odhad přesahoval volný konec police a odkaz k ní nikdy neprošel
    return boxHitsSegs([b.x0 - 0.4, b.y0 - 0.4, b.x1 + 0.4, b.y1 + 0.4], [[l[0], l[1]]]);
  });
}

/** odkaz značky nesmí jít přes obrys dílu (jen se ho dotkne hrotem) */
function leaderCrosses(res: DrawingResult, ann: DrawingAnnotation): boolean {
  if (ann.type !== "roughness" || !ann.leader) return false;
  const g = annotationGeometry(res, [ann]).polys.filter((p) => !p.fill);
  const l = g[g.length - 1]?.pts;
  if (!l || l.length !== 2) return false;
  const L = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]) || 1;
  const u: Vec2 = [(l[1][0] - l[0][0]) / L, (l[1][1] - l[0][1]) / L];
  const from: Vec2 = [l[0][0] + u[0] * 0.6, l[0][1] + u[1] * 0.6];
  const side = (p: Vec2, q: Vec2, r: Vec2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return res.polys.some((p) => p.layer === "visible" && p.pts.slice(1).some((q, i) => side(from, l[1], p.pts[i]) * side(from, l[1], q) < 0 && side(p.pts[i], q, from) * side(p.pts[i], q, l[1]) < 0));
}

/** rozměr značky s textem [mm] kolem jejího hrotu */
const BOX = { l: 5, t: 12, w: 26, h: 14 };

export function proposeSurface(res: DrawingResult, o: Partial<DrawingOptions>, anns: DrawingAnnotation[], planes: readonly PlaneNeed[] = [], /** průměry, kterým drsnost předepisuje model (BD28) */ given: readonly number[] = []): { anns: DrawingAnnotation[]; added: string[]; /** plochy, u kterých na listu není čisté místo */ noRoom: string[] } {
  const added: string[] = [];
  const noRoom: string[] = [];
  const out = [...anns];
  // značky drsnosti uživatele zůstávají jediné – kde drsnost předepsal sám, MCAD nic nenavrhuje
  if (anns.some((a) => a.type === "roughness")) return { anns: out, added, noRoom };
  for (const n of surfaceNeeds(res, anns)) {
    if (given.some((d) => Math.abs(d - n.d) < 1e-3)) continue;
    const flat = onCallout(res, out, n.ann, n.d, raText(n.ra)) ?? onSurface(res, out, n.ann, raText(n.ra)) ?? leadSurface(res, out, n.ann, raText(n.ra)) ?? onDimLine(res, out, n.ann, raText(n.ra)) ?? leadSurface(res, out, n.ann, raText(n.ra), true);
    if (flat) {
      out.push(flat);
      added.push(`Ø${n.d} ${raText(n.ra)}`);
      continue;
    }
    const at = (s: Vec2) => makeMark(res, o, out, { type: "roughness", ra: raText(n.ra) }, { on: shortId(n.ann, out) }, s).ann;
    const now = withAnnotations(res, out);
    const base = sheetOverlaps(now).total;
    const zero = at([0, 0]);
    const v = res.views.find((x) => x.key === zero.view);
    const tip = zero.type === "roughness" && zero.leader ? (v ? annToSheet([v], zero.view, zero.leader) : zero.leader) : null;
    if (!tip) continue;
    // nejbližší skutečně volné místo; když tam odkaz něco protne, další nejbližší
    const taken: { x: number; y: number; w: number; h: number }[] = [];
    let best: { ann: DrawingAnnotation; k: number } | null = null;
    for (let i = 0; i < 12; i++) {
      const occ = occupancy({ ...now, polys: [...now.polys, ...taken.map((r) => ({ layer: "thin" as const, pts: [[r.x + r.w / 2, r.y + r.h / 2], [r.x + r.w / 2 + 1, r.y + r.h / 2]] as Vec2[] }))] }, 0.5);
      const spot = freeSpot(occ, BOX.w, BOX.h, tip);
      if (!spot) break;
      const ann = at([spot[0] + BOX.l - tip[0], -(spot[1] + BOX.t - tip[1])]);
      const k = sheetOverlaps(withAnnotations(res, [...out, ann])).total - base + (leaderCrosses(res, ann) ? 2 : 0);
      if (!best || k < best.k) best = { ann, k };
      if (k <= 0) break;
      taken.push({ x: spot[0], y: spot[1], w: BOX.w, h: BOX.h });
    }
    if (!best) continue;
    out.push(best.ann);
    added.push(`Ø${n.d} ${raText(n.ra)}`);
  }
  // dosedací, těsnicí a základní roviny z modelu (vlna 27): jen čisté místo na ploše nebo s odkazem na ni, jinak nic
  for (const n of planes) {
    const ra = raText(n.ra);
    const spots = planeEdges(res, n);
    const ann = spots.filter((s) => s.on).map((s) => onSurface(s.res, out, -1, ra, s.ann)).find(Boolean) ?? spots.map((s) => leadSurface(s.res, out, -1, ra, false, s.ann, s.on ? -1 : 1)).find(Boolean);
    if (!ann) {
      noRoom.push(n.label);
      continue;
    }
    out.push(ann);
    added.push(`${n.label} ${ra}`);
  }
  return { anns: out, added, noRoom };
}

/** tolerance předepsané v modelu u funkčních prvků, které jejich kóta na listu ještě nemá */
export function modelTolerances(dc: DimCompleteResult | null, res: DrawingResult, anns: readonly DrawingAnnotation[], differs = false): { ann: string; tol: string; label: string; source: string; /** dosavadní tolerance kóty (`differs`) */ was?: string }[] {
  const out = new Map<string, { ann: string; tol: string; label: string; source: string; was?: string }>();
  /** kóta Ø / popis díry s hodnotou položky (kóta uznaná jen hodnotou vazbu na poznámku nenese) */
  const byValue = (v: number | undefined) =>
    v === undefined ? undefined : anns.find((a) => (a.type === "dim" ? (a.kind === "diameter" || /Ø/.test(a.prefix ?? "")) && Math.abs(dimValue(res.views, a) - v) < 1e-3 : a.type === "callout" && a.lines.some((l) => new RegExp(`Ø\\s*${String(v).replace(".", "[.,]")}(?![\\d.,]*\\d)`).test(l))))?.id;
  for (const q of dc?.items ?? []) {
    if (!q.functional || !q.tol || q.status !== "ok" || (q.tolState !== "missing" && !(differs && q.tolState === "differs"))) continue;
    const id = q.anns?.[0] ?? byValue(q.value ?? (q.holes ? 2 * q.holes.r : undefined));
    if (id) out.set(id, { ann: id, tol: q.tol, label: q.label, source: q.source, ...(q.tolState === "differs" ? { was: q.tols?.find((t) => t.trim()) } : {}) });
  }
  return [...out.values()];
}
