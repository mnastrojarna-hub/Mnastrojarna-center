/**
 * Vlna 27 (VM27-02, VM27-07; připomínky z prohlídky listů): nic na listu neleží přes nic.
 *
 * Kontrola překryvů dřív znala texty, kóty a drsnost. Pomocný pohled přes nárys, praporek svaru zasahující do řezu nebo odkaz
 * průměru přes značku drsnosti prošly jako „0“. Tady jsou:
 *  - `markBodies`   – těla a odkazy značek listu (drsnost, tolerance tvaru, základna, svar, stav hrany, poznámka, popis díry),
 *  - `spreadHits`   – pohled × pohled, kóta × cizí pohled, značka × pohled / značka / text / kóta / tabulka, odkaz × cizí pohled,
 *  - `freeMark`     – táž kontrola použitá už při vkládání: nejbližší místo bez překryvu,
 *  - `tidyMarks`    – totéž pro značky, které zakryl nový pohled, jiné měřítko nebo delší text (ručně umístěné zůstanou).
 */
import { annToSheet, annotationGeometry, convexHull, sheetToAnn, textBox, type AnnGeometry, type DrawingResult, type DText, type PlacedView } from "../drawing";
import type { OverlapHit } from "../drawing-overlaps";
import { tr } from "../i18n";
import type { DrawingAnnotation, Vec2 } from "../types";
import { hullOf, pushEnt, type SegIndex } from "../w28rychlost/seg-index";
import { badLead } from "./lead";

type Box = [number, number, number, number];
export type MarkBody = { id: string; type: DrawingAnnotation["type"]; view: string; name: string; /** tělo (rámeček, symbol, text) */ body: Box[]; /** odkaz k ploše */ lead: [Vec2, Vec2][] };
type Sheet = Pick<DrawingResult, "polys" | "texts" | "tables" | "frameRect"> & Partial<Pick<DrawingResult, "views" | "details" | "isoRect" | "marks" | "dimView">> & { edges?: SegIndex };

const MARKS = new Set<DrawingAnnotation["type"]>(["note", "roughness", "gdt", "datum", "callout"]);
/** značka, kterou smí program přesunout (popisy děr mají vlastní rozmístění) */
const MOVABLE = new Set<DrawingAnnotation["type"]>(["note", "roughness", "gdt", "datum", "text"]);

const near = (p: Vec2, q: Vec2, d = 0.05) => Math.hypot(p[0] - q[0], p[1] - q[1]) < d;
const boxOf = (pts: readonly Vec2[]): Box => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
const grow = (b: Box, d: number): Box => [b[0] - d, b[1] - d, b[2] + d, b[3] + d];
const meet = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const corners = (b: Box): Vec2[] => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
/** skutečné písmo je užší a nižší než odhad `textBox` */
const letters = (t: DText): Box => {
  const b = textBox(t) as Box;
  const [w, h] = [b[2] - b[0], b[3] - b[1]];
  return w > h ? [b[0] + 0.04 * w, b[1] + 0.15 * h, b[2] - 0.08 * w, b[3] - 0.15 * h] : [b[0] + 0.15 * w, b[1] + 0.04 * h, b[2] - 0.15 * w, b[3] - 0.08 * h];
};

/** úsečka × konvexní mnohoúhelník (obdélník, obrys pohledu): kus delší než `m` uvnitř */
export function cuts(p: Vec2, q: Vec2, hull: readonly Vec2[], m = 0.6): boolean {
  let t0 = 0;
  let t1 = 1;
  const d: Vec2 = [q[0] - p[0], q[1] - p[1]];
  let area = 0;
  for (let i = 0; i < hull.length; i++) area += hull[i][0] * hull[(i + 1) % hull.length][1] - hull[(i + 1) % hull.length][0] * hull[i][1];
  const sg = area >= 0 ? 1 : -1;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i];
    const b = hull[(i + 1) % hull.length];
    const n: Vec2 = [(b[1] - a[1]) * sg, (a[0] - b[0]) * sg]; // ven
    const k = n[0] * d[0] + n[1] * d[1];
    const c = n[0] * (p[0] - a[0]) + n[1] * (p[1] - a[1]);
    if (Math.abs(k) < 1e-12) {
      if (c > -1e-9) return false;
      continue;
    }
    const t = -c / k;
    if (k < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 >= t1) return false;
  }
  return (t1 - t0) * Math.hypot(d[0], d[1]) > m;
}
/** dva konvexní útvary se překrývají (dělicí osa), dotyk do `gap` mm se nepočítá */
export function clash(A: readonly Vec2[], B: readonly Vec2[], gap = 0.5): boolean {
  if (A.length < 3 || B.length < 3) return false;
  for (const [P, Q] of [[A, B], [B, A]])
    for (let i = 0; i < P.length; i++) {
      const a = P[i];
      const b = P[(i + 1) % P.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1e-9) continue;
      const n: Vec2 = [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
      const s = (X: readonly Vec2[]) => X.map((p) => p[0] * n[0] + p[1] * n[1]);
      const [x, y] = [s(P), s(Q)];
      if (Math.min(Math.max(...x), Math.max(...y)) - Math.max(Math.min(...x), Math.min(...y)) <= gap) return false;
    }
  return true;
}
function crossing(a: Vec2, b: Vec2, c: Vec2, d: Vec2, m = 0.3): boolean {
  const r: Vec2 = [b[0] - a[0], b[1] - a[1]];
  const s: Vec2 = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return false;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  const [lr, ls] = [Math.hypot(...r), Math.hypot(...s)];
  return t * lr > m && (1 - t) * lr > m && u * ls > m && (1 - u) * ls > m;
}
const segs = (pts: readonly Vec2[]): [Vec2, Vec2][] => pts.slice(1).map((q, i) => [pts[i], q]);
const distTo = (q: Vec2, a: Vec2, b: Vec2) => {
  const d: Vec2 = [b[0] - a[0], b[1] - a[1]];
  const l2 = d[0] * d[0] + d[1] * d[1] || 1;
  const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / l2));
  return Math.hypot(q[0] - a[0] - d[0] * t, q[1] - a[1] - d[1] * t);
};

/** obrys pohledu na listu (konvexní obal viditelných hran; bez hran obdélník) */
export function viewHull(v: PlacedView): Vec2[] {
  const S = (q: Vec2) => annToSheet([v], v.key, q);
  const ready = hullOf(v);
  if (ready) return ready;
  const pts: Vec2[] = [];
  for (const e of v.ents ?? []) if (!e.hidden) pushEnt(e, S, pts);
  const h = pts.length > 2 ? convexHull(pts) : [];
  return h.length > 2 ? h : corners([v.px, v.py, v.px + v.w * v.s, v.py + v.h * v.s]);
}
type Shape = { key: string; hull: Vec2[] };
function shapes(d: Sheet): Shape[] {
  const out: Shape[] = (d.views ?? []).filter((v) => v.w > 0 && v.h > 0).map((v) => ({ key: v.key, hull: viewHull(v) }));
  for (const x of d.details ?? []) out.push({ key: `detail:${x.label}`, hull: x.src?.win ? corners([x.x, x.y, x.x + x.w, x.y + x.h]) : Array.from({ length: 16 }, (_, i) => [x.x + (x.w / 2) * (1 + Math.cos((i * Math.PI) / 8)), x.y + (x.h / 2) * (1 + Math.sin((i * Math.PI) / 8))] as Vec2) });
  if (d.isoRect) out.push({ key: "iso", hull: corners(grow([d.isoRect.x, d.isoRect.y, d.isoRect.x + d.isoRect.w, d.isoRect.y + d.isoRect.h], -0.08 * Math.min(d.isoRect.w, d.isoRect.h))) });
  return out;
}
const NAMES: Record<string, string> = { front: "přední", back: "zadní", top: "horní", bottom: "spodní", left: "levý", right: "pravý", section: "řez A–A", iso: "ISO pohled" };
export const shapeName = (k: string) => (NAMES[k] ? tr(NAMES[k]) : k.startsWith("detail:") ? tr("detail {0}", k.slice(7)) : k.startsWith("aux:") ? tr("pohled {0}", k.slice(4)) : k.startsWith("cut:") ? tr("řez {0}–{0}", k.slice(4)) : k);

/** těla a odkazy značek (jednou při skládání listu – `withAnnotations`) */
export function markBodies(d: Parameters<typeof annotationGeometry>[0], anns: readonly DrawingAnnotation[]): MarkBody[] {
  const out: MarkBody[] = [];
  for (const a of anns) {
    if (!MARKS.has(a.type)) continue;
    const g: AnnGeometry = annotationGeometry(d, [a]);
    const tip = a.type === "callout" ? annToSheet(d.views, a.view, a.tip) : "leader" in a && a.leader ? annToSheet(d.views, a.view, a.leader) : null;
    const lead: [Vec2, Vec2][] = [];
    const body: Box[] = [];
    const rest: Vec2[] = [];
    if (a.type === "datum") {
      // tělo = rámeček s písmenem; trojúhelník stojí na ploše
      const [stem, box] = [g.polys[1], g.polys[2]];
      lead.push([stem.pts[0], stem.pts[1]]);
      body.push(boxOf(box.pts));
    } else {
      for (const p of g.polys) {
        if (p.img || p.layer === "center") continue;
        const i = tip ? p.pts.findIndex((q) => near(q, tip)) : -1;
        if (i < 0) rest.push(...p.pts);
        else if (!p.fill) {
          lead.push(...segs(p.pts).slice(0, 1));
          if (a.type !== "callout") rest.push(...p.pts.slice(1));
        }
      }
      if (a.type === "callout") for (const p of g.polys) if (!p.fill && p.pts.length === 3 && tip && near(p.pts[0], tip)) rest.push(...p.pts.slice(1));
      for (const t of g.texts) rest.push(...corners(letters(t)));
      if (rest.length) body.push(boxOf(rest));
    }
    if (body.length) out.push({ id: a.id, type: a.type, view: a.view, name: a.type === "callout" ? a.lines[0] ?? "" : a.type === "roughness" ? a.ra : a.type === "gdt" ? a.value : a.type === "datum" ? a.label : a.type === "note" ? a.text : "", body, lead });
  }
  return out;
}

type Ctx = { shapes: Shape[]; marks: MarkBody[]; geo: [Vec2, Vec2][]; /** hrany velkého listu v mřížce */ edges?: SegIndex; dims: { u: string; a: Vec2; b: Vec2 }[]; texts: { t: DText; box: Box }[]; tables: Box[]; frame: Box | null };
function context(d: Sheet): Ctx {
  const tables = (d.tables ?? []).map((t): Box => [t.x, t.y, t.x + t.w, t.y + t.h]);
  const inTab = (b: Box) => tables.some((t) => b[0] >= t[0] - 0.3 && b[1] >= t[1] - 0.3 && b[2] <= t[2] + 0.3 && b[3] <= t[3] + 0.3);
  return {
    shapes: shapes(d),
    marks: d.marks ?? [],
    ...(d.edges ? { edges: d.edges } : {}),
    geo: d.polys.flatMap((p) => (p.fill || p.img || p.sym || (p.layer !== "visible" && p.layer !== "thin") ? [] : segs(p.pts))),
    dims: d.polys.flatMap((p) => (p.u && /^(dim|callout):/.test(p.u) && !p.fill && !p.img ? segs(p.pts).map(([a, b]) => ({ u: p.u!, a, b })) : [])),
    texts: d.texts.filter((t) => t.s.trim()).map((t) => ({ t, box: letters(t) })).filter((x) => !inTab(x.box)),
    tables,
    frame: d.frameRect ? [d.frameRect.x, d.frameRect.y, d.frameRect.x + d.frameRect.w, d.frameRect.y + d.frameRect.h] : null,
  };
}

/** překryvy jedné značky s ostatním na listu */
function hitsOf(M: MarkBody, c: Ctx, pad = 0): OverlapHit[] {
  const out: OverlapHit[] = [];
  const own = `${M.type}:${M.id}`;
  const nm = `„${M.name}“`;
  const seen = new Set<string>();
  const add = (kind: OverlapHit["kind"], at: Box, by: string) => {
    if (seen.has(by)) return;
    seen.add(by);
    out.push({ kind, at, what: `${nm} × ${by}` });
  };
  const ends = M.lead.flat().concat(M.body.flatMap(corners));
  // kóta, ke které značka patří (dotýká se jí), není překryv
  const host = (u: string) => c.dims.some((g) => g.u === u && ends.some((q) => distTo(q, g.a, g.b) < 0.6));
  for (const b0 of M.body) {
    const b = grow(b0, pad - 0.35);
    const bc = corners(b);
    if (c.geo.some(([p, q]) => cuts(p, q, bc)) || (c.edges && [...c.edges.near(b), ...c.edges.long].some(([p, q]) => cuts(p, q, bc)))) add("mark-view", b0, tr("obrys dílu"));
    // od cizího pohledu má značka odstup aspoň 1 mm (praporek svaru končil přesně na hraně řezu)
    for (const s of c.shapes) if (s.key !== M.view && clash(corners(grow(b0, pad + 1.5)), s.hull)) add("mark-view", b0, tr("pohled {0}", shapeName(s.key)));
    for (const t of c.tables) if (meet(b, t)) add("mark-view", b0, tr("tabulka"));
    if (c.frame && (b[0] < c.frame[0] || b[1] < c.frame[1] || b[2] > c.frame[2] || b[3] > c.frame[3])) add("mark-view", b0, tr("rám listu"));
    for (const o of c.marks) if (o.id !== M.id && o.body.some((x) => meet(b, grow(x, -0.35)))) add("mark-mark", b0, `„${o.name}“`);
    for (const x of c.texts) if (x.t.u !== own && meet(b, grow(x.box, -0.2))) add("mark-mark", b0, `„${x.t.s}“`);
    for (const g of c.dims) if (g.u !== own && cuts(g.a, g.b, bc) && !host(g.u)) add("mark-dim", b0, g.u.startsWith("dim:") ? tr("kóta {0}", g.u.slice(4)) : tr("odkaz popisu {0}", g.u.slice(8)));
  }
  for (const [p, q] of M.lead) {
    const at = boxOf([p, q]);
    for (const s of c.shapes) if (s.key !== M.view && cuts(p, q, s.hull)) add("mark-view", at, tr("pohled {0}", shapeName(s.key)));
    for (const o of c.marks) {
      if (o.id === M.id) continue;
      if (o.body.some((x) => cuts(p, q, corners(grow(x, -0.35))))) add("mark-mark", at, `„${o.name}“`);
      else if (o.lead.some(([a, b]) => crossing(p, q, a, b))) add("mark-mark", at, `„${o.name}“`);
    }
    for (const x of c.texts) if (x.t.u !== own && cuts(p, q, corners(grow(x.box, -0.2)))) add("mark-mark", at, `„${x.t.s}“`);
  }
  return out;
}

/** dvojice pohledů (klíče), které leží přes sebe */
export function shapeClashes(d: Sheet): [string, string][] {
  const s = shapes(d);
  return s.flatMap((a, i) => s.slice(i + 1).flatMap((b): [string, string][] => (clash(a.hull, b.hull) ? [[a.key, b.key]] : [])));
}

/** KT28-10: kóta některého pohledu vede přes názorný pohled (izometrii) */
export function dimsOverIso(d: Sheet): boolean {
  const c = context(d);
  const iso = c.shapes.find((x) => x.key === "iso");
  if (!iso) return false;
  return c.dims.some((g) => {
    const v = d.dimView?.[g.u.slice(g.u.indexOf(":") + 1)];
    return !!v && v !== "sheet" && v !== "iso" && cuts(g.a, g.b, iso.hull);
  });
}

/**
 * LT28-29: vede čára kóty pohledu `view` přes jiný pohled? Stejné pravidlo jako překryv „kóta × jiný pohled“ v kontrole listu;
 * hledání volné polohy ho dřív neznalo a polička popisu prodloužená úchylkami zůstala zajetá do sousedního pohledu.
 */
export function dimsOverViews(d: Sheet): (view: string, segs: readonly (readonly [Vec2, Vec2])[]) => boolean {
  const s = shapes(d);
  return (view, segs) => view !== "sheet" && s.some((x) => x.key !== view && segs.some(([a, b]) => cuts(a, b, x.hull)));
}

/** překryvy, které kontrola textů a kót nevidí (pohledy přes sebe, značky přes cokoli) */
export function spreadHits(d: Sheet, known: readonly OverlapHit[] = []): OverlapHit[] {
  const c = context(d);
  const out: OverlapHit[] = [];
  for (let i = 0; i < c.shapes.length; i++)
    for (let j = i + 1; j < c.shapes.length; j++) if (clash(c.shapes[i].hull, c.shapes[j].hull)) out.push({ kind: "view-view", at: boxOf(c.shapes[j].hull), what: `${shapeName(c.shapes[i].key)} × ${shapeName(c.shapes[j].key)}` });
  // kóta jednoho pohledu přes jiný pohled
  const dv = d.dimView ?? {};
  const seen = new Set<string>();
  for (const g of c.dims) {
    const v = dv[g.u.slice(g.u.indexOf(":") + 1)];
    if (!v || v === "sheet" || seen.has(g.u)) continue;
    const s = c.shapes.find((x) => x.key !== v && cuts(g.a, g.b, x.hull));
    if (!s) continue;
    seen.add(g.u);
    out.push({ kind: "dim-view", at: boxOf([g.a, g.b]), what: `${tr("kóta {0}", g.u.slice(g.u.indexOf(":") + 1))} × ${tr("pohled {0}", shapeName(s.key))}` });
  }
  const pair = new Set<string>();
  for (const M of c.marks) {
    if (M.type === "callout") continue; // popisy děr mezi sebou a s kótami hlídá dosavadní kontrola
    for (const h of hitsOf(M, c)) {
      // totéž místo už ohlásila kontrola textů nebo drsnosti
      if (known.some((k) => meet(grow(k.at, 0.3), h.at) && k.kind !== "view-view")) continue;
      const key = h.what.split(" × ").sort().join("|");
      if (pair.has(key)) continue;
      pair.add(key);
      out.push(h);
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ hledání místa

/** list s poznámkami bez převodu do SVG a DXF (jen čáry a texty pro kontrolu) */
export function composed(d: DrawingResult, anns: readonly DrawingAnnotation[]): Sheet {
  const g = annotationGeometry(d, [...anns]);
  return { ...d, polys: [...d.polys, ...g.polys], texts: [...d.texts, ...g.texts], marks: markBodies(d, anns) };
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;
/** svislice / vodorovnice hrany, na které bod leží (null = hranu nenašla) */
function edgeAt(d: Pick<DrawingResult, "polys">, q: Vec2): [Vec2, Vec2] | null {
  let best: [Vec2, Vec2] | null = null;
  let bd = 0.4;
  for (const p of d.polys) {
    if (p.fill || p.img || (p.layer !== "visible" && p.layer !== "thin")) continue;
    for (const [a, b] of segs(p.pts)) {
      const k = distTo(q, a, b);
      if (k < bd && Math.hypot(b[0] - a[0], b[1] - a[1]) > 2) [bd, best] = [k, [a, b]];
    }
  }
  return best;
}

/** možné polohy značky od nejbližší k zadané */
function candidates(d: DrawingResult, a: DrawingAnnotation): DrawingAnnotation[] {
  const v = d.views.find((x) => x.key === a.view);
  const S = (q: Vec2) => annToSheet(d.views, a.view, q);
  const loc = (q: Vec2): Vec2 => (a.view === "sheet" || !v ? [r3(q[0]), r3(q[1])] : (sheetToAnn(v, q).map(r3) as Vec2));
  const ring = (P: Vec2, from = 0): Vec2[] => {
    const l: Vec2[] = from ? [] : [P];
    for (const r of [4, 8, 12, 16, 21, 27, 34, 42, 52, 64, 78, 95]) if (r > from) for (let i = 0; i < 16; i++) l.push([P[0] + r * Math.cos((i * Math.PI) / 8), P[1] + r * Math.sin((i * Math.PI) / 8)]);
    return l;
  };
  if (a.type === "datum") {
    // značka základny stojí kolmo na ploše, ven z dílu; po ploše se smí posunout
    const P = S(a.at);
    const e = edgeAt(d, P);
    const u: Vec2 = e ? ((l) => [(e[1][0] - e[0][0]) / l, (e[1][1] - e[0][1]) / l])(Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1])) : [1, 0];
    const mid: Vec2 = v ? [v.px + (v.w * v.s) / 2, v.py + (v.h * v.s) / 2] : P;
    const n0: Vec2 = [-u[1], u[0]];
    const out = (P[0] - mid[0]) * n0[0] + (P[1] - mid[1]) * n0[1] >= 0 ? 1 : -1;
    const list: DrawingAnnotation[] = [];
    const room = e ? ([Math.hypot(P[0] - e[0][0], P[1] - e[0][1]), Math.hypot(P[0] - e[1][0], P[1] - e[1][1])] as const) : ([0, 0] as const);
    for (const k of e ? [out, -out] : [-1, 1])
      for (const len of [10, 14, 18, 24, 30, 38])
        for (const t of [0, 4, -4, 8, -8, 13, -13, 19, -19, 26, -26, 35, -35, 46, -46]) {
          if (t && (t > 0 ? t > room[1] - 2 : -t > room[0] - 2)) continue;
          const dir: Vec2 = [r3(n0[0] * k), r3(n0[1] * k)];
          const up = Math.abs(dir[0]) < 1e-6 && dir[1] < 0;
          list.push({ ...a, at: loc([P[0] + u[0] * t, P[1] + u[1] * t]), dir: up ? undefined : dir, len: len === 10 ? undefined : len });
        }
    return list;
  }
  if (a.type === "roughness" && !a.leader) {
    const P = S(a.at);
    const e = edgeAt(d, P);
    const list: DrawingAnnotation[] = [a];
    if (e) {
      const L = Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]);
      const u: Vec2 = [(e[1][0] - e[0][0]) / L, (e[1][1] - e[0][1]) / L];
      const s0 = (P[0] - e[0][0]) * u[0] + (P[1] - e[0][1]) * u[1];
      for (let k = 3; k < L; k += 3) for (const s of [s0 + k, s0 - k]) if (s > 1.5 && s < L - 1.5) list.push({ ...a, at: loc([e[0][0] + u[0] * s, e[0][1] + u[1] * s]) });
    }
    // na ploše není místo → odkaz vedle dílu
    for (const q of ring(P, 8)) list.push({ ...a, rot: undefined, at: loc(q), leader: a.at });
    return list;
  }
  if (!MOVABLE.has(a.type) || !("at" in a)) return [a];
  // šipka na kružnici (tolerance polohy díry): odkaz míří do středu, takže se šipka po kružnici posouvá za rámečkem
  const tip = "leader" in a ? a.leader : undefined;
  const circ = tip && v ? (v.ents ?? []).find((e): e is Extract<NonNullable<PlacedView["ents"]>[number], { t: "arc" }> => e.t === "arc" && Math.abs(e.da) > 6.2 && Math.abs(Math.hypot(tip[0] - e.c[0], tip[1] - e.c[1]) - e.r) < 0.2 / v.s) : undefined;
  if (circ)
    return ring(S(a.at)).map((q, i) => {
      if (!i) return a;
      const p = loc(q);
      const l = Math.hypot(p[0] - circ.c[0], p[1] - circ.c[1]);
      if (l < circ.r * 1.05) return a;
      return { ...a, at: p, leader: [r3(circ.c[0] + ((p[0] - circ.c[0]) * circ.r) / l), r3(circ.c[1] + ((p[1] - circ.c[1]) * circ.r) / l)] } as DrawingAnnotation;
    });
  return ring(S(a.at)).map((q, i) => (i ? ({ ...a, at: loc(q) } as DrawingAnnotation) : a));
}

/** co hledání místa srovnává: překryvy značky, a jestli leží uvnitř vlastního pohledu */
function rate(d: DrawingResult, c: Ctx, a: DrawingAnnotation, pad: number): { hits: number; inside: boolean } {
  const [M] = markBodies(d, [a]);
  if (!M) {
    // volný text listu
    const g = annotationGeometry(d, [a]);
    const M2: MarkBody = { id: a.id, type: a.type, view: a.view, name: "", body: g.texts.map(letters), lead: [] };
    return { hits: hitsOf(M2, c, pad).length, inside: false };
  }
  const own = c.shapes.find((s) => s.key === a.view);
  return { hits: hitsOf(M, c, pad).length, inside: !!own && M.body.some((b) => clash(corners(b), own.hull)) };
}

/**
 * Značka na nejbližším místě, kde nepřekrývá pohled, kótu, text ani jinou značku. Kde to jde, stojí mimo díl; když volné místo
 * není, vrátí se beze změny (kontrola listu ji ohlásí). `anns` = ostatní poznámky listu.
 */
export function freeMark(d: DrawingResult, anns: readonly DrawingAnnotation[], a: DrawingAnnotation): DrawingAnnotation {
  if (!MOVABLE.has(a.type)) return a;
  const c = context(composed(d, anns.filter((x) => x.id !== a.id)));
  const list = candidates(d, a);
  const first = rate(d, c, a, 0);
  const outside = a.type === "roughness" || a.type === "text"; // drsnost stojí na ploše, text na listu
  const through = badLead(d, a);
  if (a.type !== "datum" && !first.hits && !through && (outside || !first.inside)) return a;
  let second: DrawingAnnotation | null = null;
  for (const x of list) {
    const r = rate(d, c, x, 1);
    if (r.hits || badLead(d, x)) continue;
    if (outside || !r.inside) return x;
    second ??= x;
  }
  if (!first.hits) return through ? (second ?? a) : a;
  return second ?? list.find((x) => !rate(d, c, x, 0).hits) ?? a;
}

/** značky, které teď něco překrývá, na volné místo; ručně posunuté (`placed: "user"`) zůstanou */
export function tidyMarks(d: DrawingResult, anns0: readonly DrawingAnnotation[]): { anns: DrawingAnnotation[]; moved: string[] } {
  let anns = [...anns0];
  const moved: string[] = [];
  const c = context(composed(d, anns));
  for (const M of c.marks) {
    const a = anns.find((x) => x.id === M.id)!;
    if (M.type === "callout" || a.placed === "user" || !hitsOf(M, c).length) continue;
    const n = freeMark(d, anns, a);
    if (n === a) continue;
    anns = anns.map((x) => (x.id === a.id ? n : x));
    moved.push(a.id);
  }
  return { anns: moved.length ? anns : [...anns0], moved };
}
