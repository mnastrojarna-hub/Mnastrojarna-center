/**
 * Rozmístění Chytrých kót na listu (ISO 129-1): kóty mimo obrys pohledu v řadách rovnoběžných s hranami
 * (první řada 8 mm od obrysu, další po 7 mm), texty vodorovně nebo zdola nahoru (čitelné zdola / zprava),
 * popisy děr pod stálým úhlem 45°. Žádný text nesmí překrýt jiný text, obrys pohledu, izometrii ani razítko
 * a žádná čára kóty nesmí přeškrtnout text – co se čistě umístit nedá, se vynechá a nahlásí.
 */
import { ringArcDirs, tipOnRing } from "./w28motor/ring-tip";
import { annotationGeometry, annToSheet, dimLabel, sheetToAnn, type DrawingResult, type PlacedView } from "./drawing";
import { boxesOverlap, calloutLines, calloutTexts, symbolsAsGeometry, textBox, textWidth, type Box } from "./drawing-symbols";
import type { DrawingAnnotation, Vec2 } from "./types";
import { ordinateGeom, spreadOrdinates } from "./drawing-ordinate";
import { dimTextSize, setDimLook } from "./w27vykres/dim-look";
import { rowScale } from "./w27vykres/rows-outside";
import { onEdgeCorridor } from "./w25drw/overall-corridor"; // vlna 25 kolo 11 (drw): místo pro celkové kóty

export type Side = "top" | "bottom" | "left" | "right";
type Seg = [Vec2, Vec2];
type NewAnn = DrawingAnnotation extends infer T ? (T extends unknown ? Omit<T, "id"> : never) : never;

/** požadavek na délkovou kótu: body a, b v souřadnicích pohledu, směr kótovací čáry (h = vodorovná, v = svislá) */
export type LinReq = { key: string; view: string; dir: "h" | "v"; a: Vec2; b: Vec2; sides: Side[]; prefix?: string; suffix?: string; text?: string; minRow?: number };
/** požadavek na popis s odkazem: šipka v `tip` (souřadnice pohledu) */
export type CallReq = {
  /** týž popis podruhé – stejné díry z protějšího čela v pohledu z jejich strany (vlna 27) */
  opp?: boolean;
  /** týž text smí mít i jiný popis (stejné díry na druhé roztečné kružnici) */
  own?: boolean;
  key: string;
  view: string;
  tip: Vec2;
  lines: string[];
  circle?: { c: Vec2; r: number };
  /** preferovaný směr odkazu na listu (jinak od středu pohledu ven) */
  prefer?: Vec2;
  /** kružnice (souřadnice pohledu), na kterou míří šipka radiálně – hrot se dopočítá podle směru odkazu; více = vybere se nejkratší odkaz */
  ring?: { c: Vec2; r: number };
  rings?: { c: Vec2; r: number }[];
  /** značka skupiny děr – písmeno u každé kružnice `rings` (souřadnicové kóty s více druhy děr v pohledu) */
  tag?: string;
};

export const ROW0 = 8;
export const ROW_STEP = 7;
const MAX_ROWS = 7;
/** odkaz delší než tohle [mm listu] uvnitř pohledu už se čte špatně (MO28-115) */
const LONG_LEAD = 60;
/** od této délky odkazu [mm listu] smí popis dovnitř pohledu (velké kolo, skříň); běžný list drží texty mimo obrys */
const INSIDE_LEAD = 100;

const rectOf = (v: PlacedView): Box => ({ x0: v.px, y0: v.py, x1: v.px + v.w * v.s, y1: v.py + v.h * v.s });

/** průsečík úsečky s obdélníkem (Liang–Barsky) */
export function segHitsBox(p: Vec2, q: Vec2, b: Box, pad = 0): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const clip = (pp: number, qq: number) => {
    if (Math.abs(pp) < 1e-12) return qq >= 0;
    const r = qq / pp;
    if (pp < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  return clip(-dx, p[0] - (b.x0 - pad)) && clip(dx, b.x1 + pad - p[0]) && clip(-dy, p[1] - (b.y0 - pad)) && clip(dy, b.y1 + pad - p[1]) && t0 <= t1;
}

/** obdélníky textů vykreslených poznámek (stejná cesta jako list: annotationGeometry + značky jako čáry) */
export function annotationBoxes(d: Pick<DrawingResult, "views" | "scaleValue">, anns: DrawingAnnotation[]): { id: string; boxes: Box[] }[] {
  return anns.map((a) => ({ id: a.id, boxes: symbolsAsGeometry(annotationGeometry(d, [a])).texts.map((t) => textBox(t)) }));
}

/**
 * Razítko jako překážka kót: skutečný obdélník šablony listu (ISO 7200 180 × 38, kompaktní 180 × 27, nástrojářská
 * 180 × 64 – cad/title-block.ts) včetně tabulek nad ním (kusovník, tabulka děr); bez údaje razítka výchozí 180 × 38.
 */
export function titleBlockBox(tb: DrawingResult["titleBlock"] | undefined, W: number, H: number): Box {
  if (!tb) return { x0: W - 10 - 180, y0: H - 10 - 38, x1: W - 10, y1: H - 10 };
  return { x0: tb.x, y0: tb.y - (tb.above ?? 0), x1: tb.x + tb.w, y1: tb.y + tb.h };
}

const grown = (b: Box, m: number): Box => ({ x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m });

export class DimLayout {
  readonly views: PlacedView[];
  /** obsazené texty (překážky) a čáry umístěných kót */
  readonly boxes: Box[] = [];
  readonly segs: Seg[] = [];
  /** odkazové čáry a police umístěných popisů (odkazy se nesmí křížit – nebylo by jasné, který popis patří ke kterému prvku) */
  private readonly leaders: Seg[] = [];
  /** středové / osové čáry pohledů (vrstva „center“) – text kóty přes osu je překryv „text × osa“ jako v kontrole listu
   * (drawing-overlaps.ts); osa vyčnívá z obrysu u středu oblouku mimo těleso (drážka se středem vně válce – VER6-DRAZKA-OSA) */
  private readonly axes: Seg[] = [];
  private readonly rects: Box[];
  private readonly area: Box;
  private readonly ink: readonly { pts: Vec2[] }[];
  readonly placed: { key: string; ann: NewAnn; side?: Side; row?: number; boxes?: Box[]; segs?: Seg[] }[] = [];
  /** vlna 25 kolo 11 (drw): popisy nejdřív mimo prodloužení hran pohledu (vynášecí čáry celkových kót) – w25drw/overall-corridor.ts */
  corridors = false;

  constructor(d: Pick<DrawingResult, "views" | "sheet" | "texts" | "polys"> & Partial<Pick<DrawingResult, "titleBlock" | "extraViews" | "dimLook">>) {
    if (d.dimLook !== undefined) setDimLook(d.dimLook);
    this.views = d.views;
    this.ink = d.polys.filter((p) => !p.img);
    this.rects = d.views.map(rectOf);
    // izometrie (tenké čáry) a razítko jako překážky
    const thin = d.polys.filter((p) => p.layer === "thin" && !p.width /* čáry závitu patří k pohledu */).flatMap((p) => p.pts);
    if (thin.length) this.rects.push({ x0: Math.min(...thin.map((p) => p[0])), y0: Math.min(...thin.map((p) => p[1])), x1: Math.max(...thin.map((p) => p[0])), y1: Math.max(...thin.map((p) => p[1])) });
    const W = d.sheet.w;
    const H = d.sheet.h;
    this.rects.push(titleBlockBox(d.titleBlock, W, H));
    // MO28-115: nápis řezu „A–A“ má kolem sebe 1 mm volno – kótovací čára těsně nad ním se četla jako podtržení
    for (const t of d.texts) this.boxes.push(/^[A-Z]\s*[–-]\s*[A-Z]\d?$/.test(t.s) ? grown(textBox(t), 1) : textBox(t));
    // průřez sklopený do pohledu (ISO 128-3): kóta nepatří přes jeho šrafy
    for (const x of d.extraViews ?? []) if (x.form === "revolved") this.boxes.push({ x0: x.x, y0: x.y, x1: x.x + x.w, y1: x.y + x.h });
    // čára řezu A–A (vlna 26): text kóty přes její silný konec je nečitelný stejně jako přes osu
    for (const p of d.polys) if ((p.layer === "center" || p.layer === "cut") && !p.fill && !p.img) for (let i = 0; i + 1 < p.pts.length; i++) this.axes.push([p.pts[i], p.pts[i + 1]]);
    // vlna 27: hodnota kóty nepatří na centrovací značku rámu (ISO 5457)
    this.axes.push([[0, H / 2], [25, H / 2]], [[W - 15, H / 2], [W, H / 2]], [[W / 2, 0], [W / 2, 15]], [[W / 2, H - 15], [W / 2, H]]);
    this.area = { x0: 21, y0: 11, x1: W - 11, y1: H - 11 };
  }

  rectOfView(key: string): Box | null {
    const i = this.views.findIndex((v) => v.key === key);
    return i >= 0 ? this.rects[i] : null;
  }
  private S = (view: string, q: Vec2) => annToSheet(this.views, view, q);
  private inArea = (b: Box) => b.x0 >= this.area.x0 && b.y0 >= this.area.y0 && b.x1 <= this.area.x1 && b.y1 <= this.area.y1;

  /** volné místo pro text a čáry? */
  private free(texts: Box[], segs: Seg[], ownView: string): boolean {
    const own = this.rectOfView(ownView);
    for (const b of texts) {
      if (!this.inArea(b)) return false;
      if (this.rects.some((r) => boxesOverlap(b, r, 0.6))) return false;
      if (this.boxes.some((o) => boxesOverlap(b, o, 0.4))) return false;
      if (this.segs.some(([p, q]) => segHitsBox(p, q, b, 0.2))) return false;
      if (this.axes.some(([p, q]) => segHitsBox(p, q, b, 0.2))) return false;
    }
    for (const [p, q] of segs) {
      if (this.boxes.some((o) => segHitsBox(p, q, o, 0.2))) return false;
      // čáry kót nesmí vést přes jiný pohled
      if (this.rects.some((r) => r !== own && segHitsBox(p, q, r, -0.5))) return false;
      if (!this.inArea({ x0: Math.min(p[0], q[0]), y0: Math.min(p[1], q[1]), x1: Math.max(p[0], q[0]), y1: Math.max(p[1], q[1]) })) return false;
    }
    // text se nesmí křížit s vlastními čarami jiných vynášecích čar (stačí kontrola výše) – a texty téže kóty se nepřekrývají
    return true;
  }

  /** geometrie délkové kóty v řadě `row` na straně `side` */
  linGeom(req: LinReq, side: Side, row: number, label: string): { offset: number; text: Box; segs: Seg[] } | null {
    const r = this.rectOfView(req.view);
    if (!r) return null;
    const A = this.S(req.view, req.a);
    const B = this.S(req.view, req.b);
    const dist = (ROW0 + ROW_STEP * row) * rowScale();
    if (req.dir === "h") {
      if (side !== "top" && side !== "bottom") return null;
      const y = side === "bottom" ? r.y1 + dist : r.y0 - dist;
      const A2: Vec2 = [A[0], y];
      const B2: Vec2 = [B[0], y];
      const text = textBox({ x: (A[0] + B[0]) / 2, y: y - 1.2, s: label, size: dimTextSize(), anchor: "middle" });
      return { offset: y - A[1], text, segs: [[A, A2], [B, B2], [A2, B2]] };
    }
    if (side !== "left" && side !== "right") return null;
    const x = side === "right" ? r.x1 + dist : r.x0 - dist;
    const A2: Vec2 = [x, A[1]];
    const B2: Vec2 = [x, B[1]];
    const text = textBox({ x: x - 1.2, y: (A[1] + B[1]) / 2, s: label, size: dimTextSize(), anchor: "middle", rotate: -90 });
    return { offset: x - A[0], text, segs: [[A, A2], [B, B2], [A2, B2]] };
  }

  private linAnn(req: LinReq, offset: number): NewAnn {
    return { type: "dim", view: req.view, auto: req.key, a: req.a, b: req.b, kind: req.dir === "h" ? "horizontal" : "vertical", offset: Math.round(offset * 100) / 100, ...(req.prefix ? { prefix: req.prefix } : {}), ...(req.suffix ? { suffix: req.suffix } : {}), ...(req.text != null ? { text: req.text } : {}) } as NewAnn;
  }

  /** popisek délkové kóty (stejně jako na listu) */
  linLabel(req: LinReq): string {
    const value = req.dir === "h" ? Math.abs(req.b[0] - req.a[0]) : Math.abs(req.b[1] - req.a[1]);
    return dimLabel({ kind: req.dir === "h" ? "horizontal" : "vertical", prefix: req.prefix, suffix: req.suffix, text: req.text }, value);
  }

  /** Umístí délkovou kótu do první volné řady (od `minRow`) na první vyhovující straně. */
  placeLin(req: LinReq, minRow = req.minRow ?? 0): { side: Side; row: number } | null {
    const label = this.linLabel(req);
    for (const side of req.sides) {
      for (let row = minRow; row < MAX_ROWS; row++) {
        const g = this.linGeom(req, side, row, label);
        if (!g) break;
        // kótovací čára se nesmí krýt s jinou rovnoběžnou čárou (stejná řada, překryv)
        if (!this.free([g.text], g.segs, req.view)) continue;
        if (this.segs.some(([p, q]) => overlapCollinear(p, q, g.segs[2][0], g.segs[2][1]))) continue;
        this.boxes.push(g.text);
        this.segs.push(...g.segs);
        this.placed.push({ key: req.key, ann: this.linAnn(req, g.offset), side, row, boxes: [g.text], segs: g.segs });
        return { side, row };
      }
    }
    return null;
  }

  /**
   * Souřadnicové kóty jedné osy pohledu (cad/drawing-ordinate.ts, B12): hodnoty `pts` (souřadnice pohledu) podél osy
   * `dir` od počátku `origin`, všechny v jedné řadě na první volné straně; ke každé hodnotě vede vynášecí čára z bodu
   * nejblíž řadě, blízké texty se rozestoupí zalomením. Vrátí stranu a řadu, nebo null (nevešly se – nic se neumístí).
   */
  placeOrdinates(req: { key: string; view: string; dir: "h" | "v"; origin: Vec2; pts: Vec2[]; sides: Side[] }): { side: Side; row: number } | null {
    const r = this.rectOfView(req.view);
    if (!r) return null;
    const ax = req.dir === "h" ? 0 : 1;
    const across = 1 - ax;
    const vals: { v: number; pts: Vec2[] }[] = [];
    for (const p of [req.origin, ...req.pts]) {
      const e = vals.find((x) => Math.abs(x.v - p[ax]) < 1e-3);
      if (e) e.pts.push(p);
      else vals.push({ v: p[ax], pts: [p] });
    }
    vals.sort((a, b) => a.v - b.v);
    const kind = req.dir === "h" ? "horizontal" : "vertical";
    const O = this.S(req.view, req.origin);
    for (const side of req.sides) {
      if ((req.dir === "h") !== (side === "top" || side === "bottom")) continue;
      for (let row = 0; row < MAX_ROWS; row++) {
        const dist = (ROW0 + ROW_STEP * row) * rowScale();
        const rowC = side === "bottom" ? r.y1 + dist : side === "top" ? r.y0 - dist : side === "left" ? r.x0 - dist : r.x1 + dist;
        // bod každé hodnoty nejblíž řadě (nejkratší vynášecí čára)
        const reps = vals.map((x) => x.pts.reduce((m, p) => (Math.abs(this.S(req.view, p)[across] - rowC) < Math.abs(this.S(req.view, m)[across] - rowC) ? p : m)));
        const S = reps.map((p) => this.S(req.view, p));
        const jogs = spreadOrdinates(S.map((q) => q[ax]));
        const geoms = reps.map((p, i) => ordinateGeom(S[i], req.dir, rowC, jogs[i], dimLabel({ kind }, Math.abs(p[ax] - req.origin[ax]))));
        const texts = geoms.map((g) => textBox(g.text));
        if (!this.free(texts, geoms.flatMap((g) => g.segs), req.view)) continue;
        this.boxes.push(...texts);
        reps.forEach((p, i) => {
          this.segs.push(...geoms[i].segs);
          const jog = Math.round(jogs[i] * 100) / 100;
          const ann = { type: "dim", view: req.view, auto: `${req.key}:${vals[i].v.toFixed(3)}`, a: req.origin, b: p, kind, offset: Math.round((rowC - O[across]) * 100) / 100, ord: true, ...(Math.abs(jog) >= 0.05 ? { jog } : {}) } as NewAnn;
          this.placed.push({ key: ann.auto!, ann, side, row, boxes: [texts[i]], segs: geoms[i].segs });
        });
        return { side, row };
      }
    }
    return null;
  }

  /** Jak daleko za obrys pohledu sahají umístěné kóty a popisy [mm listu] – místo, které je kolem pohledu třeba nechat. */
  overhang(): Record<string, Record<"l" | "t" | "r" | "b", number>> {
    const out: Record<string, Record<"l" | "t" | "r" | "b", number>> = {};
    for (const p of this.placed) {
      const r = this.rectOfView(p.ann.view);
      if (!r) continue;
      const o = (out[p.ann.view] ??= { l: 0, t: 0, r: 0, b: 0 });
      const pts: Vec2[] = [...(p.boxes ?? []).flatMap((b): Vec2[] => [[b.x0, b.y0], [b.x1, b.y1]]), ...(p.segs ?? []).flat()];
      for (const [x, y] of pts) {
        o.l = Math.max(o.l, r.x0 - x);
        o.r = Math.max(o.r, x - r.x1);
        o.t = Math.max(o.t, r.y0 - y);
        o.b = Math.max(o.b, y - r.y1);
      }
    }
    return out;
  }

  /** Osa souměrnosti v pohledu (čára, žádný text – bez kontroly místa). */
  placeAxis(key: string, view: string, a: Vec2, b: Vec2) {
    this.placed.push({ key, ann: { type: "centerline", view, auto: key, a, b } as NewAnn });
    // VER6-DRAZKA-OSA: nakreslená osa je pro další texty překážkou jako osy listu (kontrola listu ji vidí ve vrstvě „center“)
    this.axes.push([this.S(view, a), this.S(view, b)]);
  }

  /** Popis s odkazem pod úhlem 45° ven z pohledu; délka odkazu podle potřeby (text vždy mimo obrys). */
  placeCall(req: CallReq): boolean {
    const r = this.rectOfView(req.view);
    const view = this.views.find((v) => v.key === req.view);
    if (!r || !view) return false;
    const cx = (r.x0 + r.x1) / 2;
    const cy = (r.y0 + r.y1) / 2;
    const s2 = Math.SQRT1_2;
    const dirs: Vec2[] = [
      [s2, -s2],
      [-s2, -s2],
      [s2, s2],
      [-s2, s2],
      // vlna 26 (B6): strmější a plošší odkaz jen, když 45° vede přes jinou díru nebo roh obrysu
      ...[[0.5, 0.866], [0.866, 0.5]].flatMap(([x, y]): Vec2[] => [[x, -y], [-x, -y], [x, y], [-x, y]]),
    ];
    const circles = (view.ents ?? []).filter((e): e is Extract<typeof e, { t: "arc" }> => e.t === "arc" && !e.hidden && Math.abs(e.da) > 5).map((e) => ({ c: this.S(req.view, e.c), r: e.r * view.s }));
    const corners: Vec2[] = [[r.x0, r.y0], [r.x1, r.y0], [r.x0, r.y1], [r.x1, r.y1]];
    /** odkaz přes jinou díru / roh obrysu – čte se jako popis té druhé díry */
    const across = (C: Vec2, T: Vec2, u: Vec2, exit: number): number => {
      const near = (q: Vec2) => {
        const t = Math.max(0, Math.min(exit + 5, (q[0] - T[0]) * u[0] + (q[1] - T[1]) * u[1]));
        return Math.hypot(q[0] - T[0] - u[0] * t, q[1] - T[1] - u[1] * t);
      };
      return 80 * circles.filter((k) => Math.hypot(k.c[0] - C[0], k.c[1] - C[1]) > 0.3 && Math.hypot(k.c[0] - C[0], k.c[1] - C[1]) > k.r && near(k.c) < k.r + 0.8).length + (corners.some((q) => near(q) < 3) ? 40 : 0);
    };
    const lines = calloutLines({ lines: req.lines });
    const w = Math.max(6, ...lines.map((l) => textWidth(l, dimTextSize()))) + 2;
    const rings = req.rings?.length ? req.rings : req.ring ? [req.ring] : [{ c: req.tip, r: 0 }];
    // kandidáti: kružnice × směr, seřazení podle preferovaného směru a délky odkazu
    const cands: { T: Vec2; tip: Vec2; u: Vec2; exit: number; score: number; over: boolean; C: Vec2 }[] = [];
    for (const ring of rings) {
      const C = this.S(req.view, ring.c);
      const want: Vec2 = req.prefer ?? [C[0] - cx || 1, C[1] - cy || -1];
      const wl = Math.hypot(want[0], want[1]) || 1;
      // šipka jen na nakreslenou hranu, ne do výřezu, který kružnici přerušuje
      const real = dirs.filter((u) => tipOnRing(view.ents, ring, u, 1 / view.s));
      for (const u of real.length ? real : [...ringArcDirs(view.ents, ring), ...dirs]) {
        const T: Vec2 = [C[0] + u[0] * ring.r * view.s, C[1] + u[1] * ring.r * view.s];
        const tx = u[0] > 0 ? (r.x1 - T[0]) / u[0] : (r.x0 - T[0]) / u[0];
        const ty = u[1] > 0 ? (r.y1 - T[1]) / u[1] : (r.y0 - T[1]) / u[1];
        const exit = Math.max(0, Math.min(tx, ty));
        const align = (u[0] * want[0] + u[1] * want[1]) / wl;
        const tip: Vec2 = [ring.c[0] + u[0] * ring.r, ring.c[1] + u[1] * ring.r];
        cands.push({ T, tip, u, exit, C, over: false, score: exit - 25 * align + (Math.abs(Math.abs(u[0]) - s2) > 1e-6 ? 12 : 0) });
        // MO28-115: z díry za přírubou je vidět jen vnitřní část kružnice – šipka na ni smí přijít i zvenku přes tutéž díru,
        // dřív vedl odkaz přes celý pohled na druhou stranu
        if (exit > LONG_LEAD && ring.r * view.s < 5)
          for (const o of dirs) {
            const ox = o[0] > 0 ? (r.x1 - T[0]) / o[0] : (r.x0 - T[0]) / o[0];
            const oy = o[1] > 0 ? (r.y1 - T[1]) / o[1] : (r.y0 - T[1]) / o[1];
            const oe = Math.max(0, Math.min(ox, oy));
            if (oe < LONG_LEAD) cands.push({ T, tip, u: o, exit: oe, C, over: false, score: oe - 25 * ((o[0] * want[0] + o[1] * want[1]) / wl) + 30 });
          }
      }
    }
    // deska se stovkami děr: přes jiné díry se posuzují jen nejbližší odkazy, zbytek by byl stejně delší
    if (cands.length > 240) cands.sort((a, b) => a.score - b.score).splice(240);
    for (const q of cands) {
      const over = across(q.C, q.T, q.u, q.exit);
      q.over = over >= 80;
      q.score += over;
    }
    cands.sort((a, b) => a.score - b.score);
    // MO28-115: z nitra velkého pohledu by odkaz vedl přes celý díl – popis na volné místo uvnitř pohledu
    if (cands.length && Math.min(...cands.map((q) => q.exit)) > INSIDE_LEAD && this.placeInside(req, view, r, cands, lines, rings, circles)) return true;
    // odkaz přes jinou díru až tehdy, když se popis nikam jinam nevejde (B6)
    for (const strict of cands.some((q) => q.over) ? [true, false] : [false])
    for (const keepClear of this.corridors ? [true, false] : [false])
    for (const extra of [5, 8, 12, 16, 21, 27, 34]) {
      for (const { T, tip, u, exit, over } of cands) {
        if (strict && over) continue;
        const K: Vec2 = [T[0] + u[0] * (exit + extra), T[1] + u[1] * (exit + extra)];
        const right = u[0] >= 0;
        const texts = calloutTexts(K, lines, right).map((t) => textBox(t));
        const shelf: Vec2 = [K[0] + (right ? w : -w), K[1]];
        const segs: Seg[] = [[T, K], [K, shelf]];
        if (!this.free(texts, [], req.view)) continue;
        if (keepClear && onEdgeCorridor(texts, r)) continue;
        // odkaz smí vést přes vlastní pohled, ne přes texty a jiné pohledy
        if (this.boxes.some((o) => segs.some(([p, q]) => segHitsBox(p, q, o, 0.2)))) continue;
        const own = this.rectOfView(req.view);
        if (this.rects.some((rr) => rr !== own && segs.some(([p, q]) => segHitsBox(p, q, rr, -0.5)))) continue;
        if (this.leaders.some(([p, q]) => segs.some(([a, b]) => segsCross(p, q, a, b)))) continue;
        this.putCall(req, view, tip, K, rings, texts, segs);
        return true;
      }
    }
    return false;
  }

  private putCall(req: CallReq, view: PlacedView, tip: Vec2, K: Vec2, rings: readonly { c: Vec2; r: number }[], texts: Box[], segs: Seg[]) {
    this.boxes.push(...texts);
    this.segs.push(...segs);
    this.leaders.push(...segs);
    const at: Vec2 = sheetToAnn(view, K);
    const round = (q: Vec2): Vec2 => [Math.round(q[0] * 1000) / 1000, Math.round(q[1] * 1000) / 1000];
    const tags = req.tag ? { tag: req.tag, tags: rings.map((g) => ({ c: round(g.c), r: Math.round(g.r * 1000) / 1000 })) } : {};
    this.placed.push({ key: req.key, ann: { type: "callout", view: req.view, auto: req.key, tip: round(tip), at: round(at), lines: req.lines, ...(req.circle ? { circle: req.circle } : {}), ...tags } as NewAnn, boxes: texts, segs });
  }

  /**
   * MO28-115: popis na prázdné místo uvnitř pohledu – nejkratší odkaz, každá přejetá čára obrysu se počítá jako 6 mm; u velké
   * kružnice (rozteč, vývrt) smí šipka přijít i zevnitř. false = nic výrazně kratšího než odkaz ven z pohledu
   */
  private placeInside(req: CallReq, view: PlacedView, r: Box, cands: readonly { T: Vec2; tip: Vec2; u: Vec2; exit: number; C: Vec2 }[], lines: string[], rings: readonly { c: Vec2; r: number }[], circles: readonly { c: Vec2; r: number }[]): boolean {
    const w = Math.max(6, ...lines.map((l) => textWidth(l, dimTextSize()))) + 2;
    const ink = this.drawnIn(r);
    const axes = flatSegs(this.axes);
    const onInk = (b: Box) => ink.near(b).some(([p, q]) => segHitsBox(p, q, b, 1)) || this.axes.some(([p, q]) => segHitsBox(p, q, b, 1));
    const out = 0.7 * Math.min(...cands.map((q) => q.exit));
    const big = (q: { T: Vec2; C: Vec2 }) => Math.hypot(q.T[0] - q.C[0], q.T[1] - q.C[1]) > 15;
    const all = cands.flatMap((q) => (big(q) ? [q, { ...q, u: [-q.u[0], -q.u[1]] as Vec2 }] : [q]));
    let best: { cost: number; tip: Vec2; K: Vec2; texts: Box[]; segs: Seg[] } | null = null;
    for (let lead = 7; lead <= out && lead < (best?.cost ?? Infinity); lead += 3)
      for (const { T, tip, u, C } of all) {
        const K: Vec2 = [T[0] + u[0] * lead, T[1] + u[1] * lead];
        const right = u[0] >= 0;
        const shelf: Vec2 = [K[0] + (right ? w : -w), K[1]];
        // police mimo pohled vyřadí většinu míst dřív, než se skládají obdélníky textů (MO28-105)
        const out2 = (b: Box) => b.x0 < r.x0 + 2 || b.x1 > r.x1 - 2 || b.y0 < r.y0 + 2 || b.y1 > r.y1 - 2;
        const line: Box = { x0: Math.min(K[0], shelf[0]), x1: Math.max(K[0], shelf[0]), y0: K[1] - 0.1, y1: K[1] + 0.1 };
        if (out2(line)) continue;
        const texts = calloutTexts(K, lines, right).map((t) => textBox(t));
        const area = [...texts, line];
        if (area.some(out2)) continue;
        if (area.some((b) => this.boxes.some((o) => boxesOverlap(b, o, 1)) || this.segs.some(([p, q]) => segHitsBox(p, q, b, 1)) || onInk(b))) continue;
        const segs: Seg[] = [[T, K], [K, shelf]];
        if (this.boxes.some((o) => segHitsBox(T, K, o, 0.2)) || this.leaders.some(([p, q]) => segs.some(([m, n]) => segsCross(p, q, m, n)))) continue;
        // odkaz přes jinou díru se čte jako její popis
        if (circles.some((k) => k.r < 15 && Math.hypot(k.c[0] - C[0], k.c[1] - C[1]) > Math.max(0.3, k.r) && segHitsBox(T, K, grown({ x0: k.c[0], y0: k.c[1], x1: k.c[0], y1: k.c[1] }, k.r + 0.8), 0))) continue;
        // přejeté čáry se počítají jen do ceny, se kterou místo ještě může vyhrát
        const limit = Math.min(out, best?.cost ?? Infinity);
        const most = Math.ceil((limit - lead) / 6) + 1;
        const n = ink.crossed(T, K, most);
        const cost = lead + 6 * (n >= most ? n : n + crossings(axes, T, K, most - n));
        if (cost < limit) best = { cost, tip, K, texts, segs };
      }
    if (best) this.putCall(req, view, best.tip, best.K, rings, best.texts, best.segs);
    return !!best;
  }

  private inkOf = new Map<Box, Ink>();
  /** nakreslené čáry uvnitř pohledu (obrys, šrafy) – popis uvnitř pohledu na ně nesmí */
  private drawnIn(r: Box): Ink {
    let s = this.inkOf.get(r);
    if (!s) this.inkOf.set(r, (s = inkGrid(this.ink.flatMap((p) => p.pts.slice(1).map((q, i): Seg => [p.pts[i], q])).filter(([p, q]) => segHitsBox(p, q, r, 0)), r)));
    return s;
  }
}

/** čáry pohledu a jejich výběr kolem obdélníku (do 1 mm) – velký pohled má tisíce úseček a popis zkouší tisíce míst */
type Ink = { /** kolik čar kříží úsečka uvnitř pohledu (nejvýš `most`) */ crossed: (p: Vec2, q: Vec2, most: number) => number; near: (b: Box) => Seg[] };
const flatSegs = (l: readonly Seg[]): Float64Array => {
  const f = new Float64Array(4 * l.length);
  l.forEach(([p, q], i) => f.set([p[0], p[1], q[0], q[1]], 4 * i));
  return f;
};
/** kolik úseček (x0, y0, x1, y1 za sebou) kříží úsečku p–q – týž výpočet jako `segsCross`; počítá nejvýš do `most` */
export function crossings(f: Float64Array, p: Vec2, q: Vec2, most = Infinity, only?: readonly number[]): number {
  const [px, py, qx, qy] = [p[0], p[1], q[0], q[1]];
  const [x0, x1, y0, y1] = [Math.min(px, qx), Math.max(px, qx), Math.min(py, qy), Math.max(py, qy)];
  const [dx, dy] = [qx - px, qy - py];
  let n = 0;
  const len = only ? only.length : f.length / 4;
  for (let k = 0; k < len && n < most; k++) {
    const i = 4 * (only ? only[k] : k);
    const [ax, ay, bx, by] = [f[i], f[i + 1], f[i + 2], f[i + 3]];
    if ((ax < x0 && bx < x0) || (ax > x1 && bx > x1) || (ay < y0 && by < y0) || (ay > y1 && by > y1)) continue;
    const u = dx * (ay - py) - dy * (ax - px);
    const v = dx * (by - py) - dy * (bx - px);
    if (Math.abs(u) < 1e-9 || Math.abs(v) < 1e-9 || u > 0 === v > 0) continue;
    const s = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
    const t = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax);
    if (Math.abs(s) < 1e-9 || Math.abs(t) < 1e-9 || s > 0 === t > 0) continue;
    n++;
  }
  return n;
}
function inkGrid(list: Seg[], r: Box): Ink {
  const C = 8;
  const cells = new Map<number, number[]>();
  const nx = Math.ceil((r.x1 - r.x0) / C) + 1;
  const range = (a: number, b: number, o: number, end: number) => [Math.max(0, Math.floor((Math.min(a, b) - 1 - o) / C)), Math.min(Math.floor((end - o) / C), Math.floor((Math.max(a, b) + 1 - o) / C))];
  list.forEach((s, n) => {
    const [i0, i1] = range(s[0][0], s[1][0], r.x0, r.x1);
    const [j0, j1] = range(s[0][1], s[1][1], r.y0, r.y1);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const c = { x0: r.x0 + i * C, y0: r.y0 + j * C, x1: r.x0 + (i + 1) * C, y1: r.y0 + (j + 1) * C };
        if ((i1 > i0 || j1 > j0) && !segHitsBox(s[0], s[1], c, 1)) continue;
        const k = j * nx + i;
        const l = cells.get(k);
        if (l) l.push(n);
        else cells.set(k, [n]);
      }
  });
  const flat = flatSegs(list);
  /** čára už vybraná v tomto dotazu (pořadí dotazu) */
  const seen = new Int32Array(list.length);
  let query = 0;
  return {
    crossed: (p, q, most) => {
      query++;
      const picked: number[] = [];
      const [a, b] = p[1] <= q[1] ? [p, q] : [q, p];
      const [j0, j1] = range(a[1], b[1], r.y0, r.y1);
      // v každé řadě mřížky jen buňky, kterými úsečka vede (s 1 mm navíc – tak jsou čáry do buněk zařazené)
      const at = (y: number) => a[0] + ((b[0] - a[0]) * Math.max(0, Math.min(1, (y - a[1]) / (b[1] - a[1] || 1))));
      for (let j = j0; j <= j1; j++) {
        const y = r.y0 + j * C;
        const [i0, i1] = range(at(y - 1), b[1] - a[1] > 1e-9 ? at(y + C + 1) : b[0], r.x0, r.x1);
        for (let i = i0; i <= i1; i++)
          for (const n of cells.get(j * nx + i) ?? [])
            if (seen[n] !== query) {
              seen[n] = query;
              picked.push(n);
            }
      }
      return crossings(flat, p, q, most, picked);
    },
    near: (b) => {
      const [i0, i1] = range(b.x0, b.x1, r.x0, r.x1);
      const [j0, j1] = range(b.y0, b.y1, r.y0, r.y1);
      const out: Seg[] = [];
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const n of cells.get(j * nx + i) ?? []) out.push(list[n]);
      return out;
    },
  };
}

/** dvě úsečky se vlastně kříží (průsečík uvnitř obou, ne jen dotyk koncem) */
export function segsCross(p: Vec2, q: Vec2, a: Vec2, b: Vec2): boolean {
  const o = (u: Vec2, v: Vec2, w: Vec2) => {
    const x = (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
    return Math.abs(x) < 1e-9 ? 0 : Math.sign(x);
  };
  return o(p, q, a) * o(p, q, b) < 0 && o(a, b, p) * o(a, b, q) < 0;
}

/** dvě úsečky na téže přímce, které se překrývají (kóty přes sebe) */
function overlapCollinear(p: Vec2, q: Vec2, a: Vec2, b: Vec2): boolean {
  const horiz = (s: Vec2, t: Vec2) => Math.abs(s[1] - t[1]) < 0.3;
  const vert = (s: Vec2, t: Vec2) => Math.abs(s[0] - t[0]) < 0.3;
  if (horiz(p, q) && horiz(a, b) && Math.abs(p[1] - a[1]) < 0.3) return Math.min(Math.max(p[0], q[0]), Math.max(a[0], b[0])) - Math.max(Math.min(p[0], q[0]), Math.min(a[0], b[0])) > 0.3;
  if (vert(p, q) && vert(a, b) && Math.abs(p[0] - a[0]) < 0.3) return Math.min(Math.max(p[1], q[1]), Math.max(a[1], b[1])) - Math.max(Math.min(p[1], q[1]), Math.min(a[1], b[1])) > 0.3;
  return false;
}
