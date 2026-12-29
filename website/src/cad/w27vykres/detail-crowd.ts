/**
 * Detail pro nahuštěné kóty při `výkres dokótovat` (ISO 128-34, ISO 129-1). Kde se na malém místě sejdou kóty kratší než jejich
 * vlastní šipky nebo průměry, jejichž vynášecí čáry skoro splývají, založí se zvětšený detail v normalizovaném měřítku a kóty se
 * do něj přesunou – v pohledu nezůstanou.
 *
 * Průměr v detailu, kam se protější površka ani osa nevejde, má kótovací čáru jen od jedné strany (ISO 129-1, 5.7).
 *
 * Přesouvají se jen kóty z programu; kóta zadaná nebo umístěná uživatelem zůstává. Detail vznikne, jen když se na list vejde,
 * úplnost kót neklesne a překryvů nepřibude.
 */
import { dimLabel, nextDetailLabel, STANDARD_SCALES, withAnnotations, type DetailView, type DrawingOptions, type DrawingResult, type PlacedView } from "../drawing";
import type { SmartDims } from "../drawing-dims";
import type { DimCompleteResult } from "../dim-complete";
import { textWidth } from "../drawing-symbols";
import { uid, type DetailDimRef, type DrawingAnnotation, type Vec2 } from "../types";
import { freeSpot, occupancy } from "../w26vykres/free";
import { overlapsAll } from "../w26vykres/frame-gap";
import { quiet } from "../w28hlaseni/quiet";
import { dimTextSize } from "./dim-look";
import { rowHits } from "./neat";
import { rowScale } from "./rows-outside";
import { packRows } from "./rows-pack";

export type Lin = Extract<DrawingAnnotation, { type: "dim" }> & { kind: "horizontal" | "vertical"; a: Vec2; b: Vec2; offset: number };
/** kóta v detailu: konce v souřadnicích pohledu; u průměru jen jeden konec leží v detailu */
export type Moved = { a: Lin; k: 0 | 1; c: number[]; half?: number };
export type Crowd = { view: string; items: Moved[]; c: Vec2; r: number; pts: Vec2[]; /** nejkratší délka a nejmenší rozestup poloměrů [mm] */ min: number; gap: number };

/** kóta kratší než tohle nemá mezi šipkami místo ani pro ně [mm listu] */
const TIGHT = 4.5;
/** krátká kóta, která patří k témuž drobnému tvaru [mm listu] */
const SMALL = 12;
/** vynášecí čáry blíž u sebe už na výtisku splývají [mm listu] */
const NEAR = 1.5;
/** aspoň tolik nahuštěných kót, aby detail list zpřehlednil */
const ENOUGH = 4;
const MAX_DETAILS = 3;
const ROW = 7;
const r2 = (x: number) => Math.round(x * 100) / 100;
const isLin = (a: DrawingAnnotation): a is Lin => a.type === "dim" && (a.kind === "horizontal" || a.kind === "vertical") && !a.ord && !a.text;
const mine = (a: DrawingAnnotation): a is Lin => isLin(a) && a.view !== "sheet" && a.placed !== "user" && (!!a.auto || !!a.filled) && !/\(=/.test(a.suffix ?? "");
const same = (a: number, b: number) => Math.abs(a - b) < 0.01;

/** viditelné vrcholy pohledu */
export function corners(v: PlacedView): Vec2[] {
  const out: Vec2[] = [];
  const put = (p: Vec2) => {
    if (!out.some((q) => same(q[0], p[0]) && same(q[1], p[1]))) out.push(p);
  };
  for (const e of v.ents ?? []) {
    if (e.hidden) continue;
    if (e.t === "line") {
      put(e.a);
      put(e.b);
    } else if (Math.abs(e.da) < 2 * Math.PI - 1e-3) for (const t of [e.a0, e.a0 + e.da]) put([e.c[0] + e.r * Math.cos(t), e.c[1] + e.r * Math.sin(t)]);
  }
  return out;
}

type Group = { k: 0 | 1; items: Moved[]; lo: number; hi: number; crowded: number };

/** shluky na jedné ose: krátké kóty vedle sebe a průměry s vynášecími čarami těsně u sebe */
function groups(v: PlacedView, dims: Lin[], k: 0 | 1): Group[] {
  const list = dims.filter((a) => (a.kind === "horizontal") === (k === 0));
  const out: Group[] = [];
  const ext = k ? v.h : v.w;
  const small = list
    .map((a) => ({ a, lo: Math.min(a.a[k], a.b[k]), hi: Math.max(a.a[k], a.b[k]) }))
    .filter((x) => (x.hi - x.lo) * v.s < SMALL && x.hi - x.lo > 1e-3 && !same(x.hi - x.lo, ext))
    .sort((p, q) => p.lo - q.lo);
  for (const x of small) {
    const g = out.find((q) => x.lo - q.hi < 6 / v.s && q.lo - x.hi < 6 / v.s);
    const it: Moved = { a: x.a, k, c: [x.a.a[k], x.a.b[k]] };
    const tight = Number((x.hi - x.lo) * v.s < TIGHT);
    if (g) {
      g.items.push(it);
      g.lo = Math.min(g.lo, x.lo);
      g.hi = Math.max(g.hi, x.hi);
      g.crowded += tight;
    } else out.push({ k, items: [it], lo: x.lo, hi: x.hi, crowded: tight });
  }
  // průměry souměrné podle téže osy
  const dia = list
    .filter((a) => /^[Ø⌀]/.test(a.prefix ?? "") && Math.abs(a.a[k] - a.b[k]) * v.s >= SMALL)
    .map((a) => ({ a, m: (a.a[k] + a.b[k]) / 2, r: Math.abs(a.a[k] - a.b[k]) / 2 }))
    .sort((p, q) => p.r - q.r);
  for (let i = 0; i < dia.length; ) {
    let j = i + 1;
    while (j < dia.length && same(dia[j].m, dia[i].m) && (dia[j].r - dia[j - 1].r) * v.s < NEAR) j++;
    if (j - i >= 3)
      for (const sg of [1, -1]) {
        const items = dia.slice(i, j).map(({ a, m, r }): Moved => ({ a, k, c: [m + sg * r], half: m - sg * r }));
        const c = items.map((x) => x.c[0]);
        out.push({ k, items, lo: Math.min(...c), hi: Math.max(...c), crowded: j - i });
      }
    i = j;
  }
  return out;
}

/** nejužší úsek druhé osy, ve kterém má každá souřadnice shluku svůj vrchol */
function window(g: Group, pts: readonly Vec2[]): { items: Moved[]; pts: Vec2[] } | null {
  const o = 1 - g.k;
  const cs = [...new Set(g.items.flatMap((x) => x.c).map(r2))];
  const on = pts.filter((p) => cs.some((c) => Math.abs(p[g.k] - c) < 0.02)).sort((p, q) => p[o] - q[o]);
  const have = cs.filter((c) => on.some((p) => Math.abs(p[g.k] - c) < 0.02));
  if (!have.length) return null;
  let best: Vec2[] | null = null;
  for (let i = 0; i < on.length; i++)
    for (let j = i; j < on.length; j++) {
      if (best && on[j][o] - on[i][o] >= best[best.length - 1][o] - best[0][o]) break;
      const part = on.slice(i, j + 1);
      if (have.every((c) => part.some((p) => Math.abs(p[g.k] - c) < 0.02))) {
        best = part;
        break;
      }
    }
  if (!best) return null;
  const part = best;
  return { items: g.items.filter((x) => x.c.every((c) => part.some((p) => Math.abs(p[g.k] - c) < 0.02))), pts: part };
}

/** místa listu, kde se hromadí drobné nebo skoro stejné kóty (nejvíc nahuštěné první) */
export function crowds(res: Pick<DrawingResult, "views" | "sheet">, anns: readonly DrawingAnnotation[]): Crowd[] {
  const out: Crowd[] = [];
  for (const v of res.views) {
    if (!v.cam || !v.ents || v.brk?.length) continue;
    const dims = anns.filter((a): a is Lin => a.view === v.key && mine(a));
    if (dims.length < ENOUGH) continue;
    const pts = corners(v);
    const [H, V] = [groups(v, dims, 0), groups(v, dims, 1)];
    const cand: { items: Moved[]; pts: Vec2[]; crowded: number }[] = [];
    const add = (items: Moved[], p: Vec2[], g: Group[]) => {
      const kept = new Set(items);
      const near = g.filter((x) => x.items.some((y) => y.half !== undefined)).flatMap((x) => x.items).filter((x) => kept.has(x)).length;
      const tight = items.filter((x) => x.half === undefined && Math.abs(x.c[0] - x.c[1]) * v.s < TIGHT).length;
      if (near + tight >= ENOUGH) cand.push({ items, pts: p, crowded: near + tight });
    };
    // oba směry na témž tvaru: vrcholy v obdélníku obou rozsahů
    for (const h of H)
      for (const w of V) {
        const e = 0.02;
        const box = pts.filter((p) => p[0] >= h.lo - e && p[0] <= h.hi + e && p[1] >= w.lo - e && p[1] <= w.hi + e);
        // vrchol kousek za krajem (horní hrana nad poslední malou kótou) detail jen nepatrně zvětší
        const m = 0.2 * Math.max(h.hi - h.lo, w.hi - w.lo);
        for (const x of [...h.items, ...w.items])
          for (const c of x.c) {
            if (box.some((p) => Math.abs(p[x.k] - c) < e)) continue;
            const q = pts.filter((p) => Math.abs(p[x.k] - c) < e && p[0] >= h.lo - m && p[0] <= h.hi + m && p[1] >= w.lo - m && p[1] <= w.hi + m);
            if (q.length) box.push(q[0]);
          }
        const ok = (x: Moved) => x.c.every((c) => box.some((p) => Math.abs(p[x.k] - c) < e));
        const [a, b] = [h.items.filter(ok), w.items.filter(ok)];
        if (a.length && b.length) add([...a, ...b], box.filter((p) => [...a, ...b].some((x) => x.c.some((c) => Math.abs(p[x.k] - c) < e))), [h, w]);
      }
    for (const g of [...H, ...V]) {
      const w = window(g, pts);
      if (w) add(w.items, w.pts, [g]);
    }
    const used = new Set<string>();
    for (const x of cand.sort((p, q) => q.crowded - p.crowded || spread(p.pts) - spread(q.pts))) {
      if (x.items.some((y) => used.has(y.a.id))) continue;
      const xs = x.pts.map((p) => p[0]);
      const ys = x.pts.map((p) => p[1]);
      const [w, h] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
      const lens = x.items.flatMap((y) => (y.half === undefined ? [Math.abs(y.c[0] - y.c[1])] : []));
      const rs = [0, 1].flatMap((k) => {
        const c = x.items.flatMap((y) => (y.half !== undefined && y.k === k ? y.c : [])).sort((p, q) => p - q);
        return c.slice(1).map((q, i) => q - c[i]);
      });
      for (const y of x.items) used.add(y.a.id);
      out.push({ view: v.key, items: x.items, pts: x.pts, c: [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2], r: Math.hypot(w, h) / 2, min: lens.length ? Math.min(...lens) : Infinity, gap: rs.length ? Math.min(...rs) : Infinity });
    }
  }
  return out;
}
const spread = (p: readonly Vec2[]) => (p.length ? Math.hypot(Math.max(...p.map((q) => q[0])) - Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1])) - Math.min(...p.map((q) => q[1]))) : Infinity);

/** měřítka detailu od nejvhodnějšího: normalizovaná, aspoň 2× větší než pohled, kruh se na list rozumně vejde */
export function detailScales(res: Pick<DrawingResult, "sheet">, view: Pick<PlacedView, "w" | "h" | "s">, x: Pick<Crowd, "r" | "min" | "gap">): number[] {
  // kruh smí být nejvýš tři čtvrtiny velikosti pohledu – výsek větší než celý díl list nezpřehlední
  const limit = Math.max(80, Math.min(0.28 * Math.min(res.sheet.w, res.sheet.h), 0.75 * view.s * Math.max(view.w, view.h)));
  const all = [...STANDARD_SCALES].filter((k) => k >= 2 * view.s - 1e-9 && 2 * radius(x.r, k) * k <= limit).sort((a, b) => a - b);
  const i = all.findIndex((k) => x.min * k >= TIGHT && x.gap * k >= NEAR);
  return all.slice(0, i < 0 ? undefined : i + 1).reverse();
}
export const radius = (r: number, k: number) => Math.ceil((r + Math.max(0.06 * r, 2 / k)) * 100) / 100;

/** kóty v detailu: řady vedle kruhu (svislé) a pod ním (vodorovné), kratší blíž; `room` = místo kolem kruhu [mm listu] */
export function layoutDetail(x: Crowd, k: number, r: number): { dims: { m: Moved; p1: Vec2; p2: Vec2; line: number; jog?: number }[]; room: { l: number; r: number; b: number } } {
  const R = r * k;
  const step = ROW * rowScale();
  const S = (p: Vec2): Vec2 => [(p[0] - x.c[0]) * k, (p[1] - x.c[1]) * k];
  const width = (a: Lin) => textWidth(dimLabel(a, Math.abs(a.a[a.kind === "vertical" ? 1 : 0] - a.b[a.kind === "vertical" ? 1 : 0])), dimTextSize());
  /** vrchol souřadnice `c` na ose `q` nejblíž straně, kam vedou vynášecí čáry */
  const vertex = (q: 0 | 1, c: number, sg: number) => x.pts.filter((p) => Math.abs(p[q] - c) < 0.02).sort((a, b) => sg * (b[1 - q] - a[1 - q]))[0];
  const dims: { m: Moved; p1: Vec2; p2: Vec2; line: number; jog?: number }[] = [];
  const room = { l: 0, r: 0, b: 0 };
  type Row = { from: number; to: number; d: number };
  const place = (rows: Row[], from: number, to: number) => {
    let d = 6;
    for (const p of rows) if (from < p.to && p.from < to) d = Math.max(d, p.d + step);
    return d;
  };
  const rows: Record<"l" | "r" | "b", Row[]> = { l: [], r: [], b: [] };
  const list = x.items.filter((m) => m.half === undefined).sort((p, q) => Math.abs(p.c[0] - p.c[1]) - Math.abs(q.c[0] - q.c[1]));
  for (const m of list) {
    const w = width(m.a);
    const best = (m.k === 0 ? (["b"] as const) : (["l", "r"] as const)).map((side) => {
      const sg = side === "l" ? -1 : 1;
      const [p1, p2] = m.c.map((c) => vertex(m.k, c, sg)) as [Vec2, Vec2];
      const [a, b] = [S(p1)[m.k], S(p2)[m.k]];
      const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
      const span = hi - lo;
      // hodnota mezi šipkami, nad vnějšími šipkami, nebo za šipkou
      const out = span < w + 7;
      const beside = span < w + 1;
      const tries = beside ? [1, -1] : [0];
      const opts = tries.map((s) => {
        const [f, t] = !out ? [lo + 0.5, hi - 0.5] : s ? (s > 0 ? [lo - 5, hi + 5 + w] : [lo - 5 - w, hi + 5]) : [lo - 5, hi + 5];
        return { d: place(rows[side], f, t), f, t, jog: s ? s * Math.sign(b - a || 1) * (span / 2 + 4 + w / 2) : undefined };
      }).sort((p, q) => p.d - q.d);
      const travel = Math.max(...[p1, p2].map((p) => R - sg * S(p)[1 - m.k]));
      return { side, p1, p2, ...opts[0], cost: opts[0].d + 0.4 * travel };
    }).sort((p, q) => p.cost - q.cost)[0];
    rows[best.side].push({ from: best.f, to: best.t, d: best.d });
    room[best.side] = Math.max(room[best.side], best.d + (best.side === "l" ? dimTextSize() + 2 : 2));
    dims.push({ m, p1: best.p1, p2: best.p2, line: (best.side === "l" ? -1 : 1) * (R + best.d), ...(best.jog ? { jog: r2(best.jog) } : {}) });
  }
  // průměry s jednou šipkou: menší blíž ke kruhu – jejich kótovací čáry vedou k ose, od vynášecích čar větších průměrů
  for (const q of [0, 1] as const) {
    const side = q === 0 ? "b" : ("r" as const);
    const half = x.items.filter((m) => m.half !== undefined && m.k === q).sort((a, b) => Math.abs(a.c[0] - a.half!) - Math.abs(b.c[0] - b.half!));
    for (const m of half) {
      const p1 = vertex(q, m.c[0], 1);
      const p2: Vec2 = [...p1];
      p2[q] = m.half!;
      const d = Math.max(6, ...rows[side].map((p) => p.d + step));
      rows[side].push({ from: -Infinity, to: Infinity, d });
      room[side] = Math.max(room[side], d + 2);
      const to = Math.sign(m.half! - m.c[0]);
      // konec kótovací čáry s hodnotou za krajem kruhu
      if (q === 0) room[to < 0 ? "l" : "r"] = Math.max(room[to < 0 ? "l" : "r"], to * S(p1)[0] + 9 + width(m.a) - R);
      dims.push({ m, p1, p2, line: R + d });
    }
  }
  return { dims, room };
}

/** kóty přesunuté do detailu `label` (u průměru jen jeden konec v kruhu) */
export function moved(x: Crowd, k: number, r: number, label: string): { anns: Map<string, DrawingAnnotation>; off: string[] } {
  const anns = new Map<string, DrawingAnnotation>();
  const off: string[] = [];
  for (const { m, p1, p2, line, jog } of layoutDetail(x, k, r).dims) {
    const { auto, view, snap: _s, edge: _e, geo: _g, pack: _p, placed: _q, jog: _j, offset: _o, ...rest } = m.a as Lin & { snap?: unknown; edge?: unknown; geo?: unknown; pack?: unknown; jog?: number };
    void [_s, _e, _g, _p, _q, _j, _o];
    const det: DetailDimRef = { label, view, p1, p2, ...(m.half !== undefined ? { half: true as const } : {}) };
    // bod na listu dopočítá vazba na detail; odsazení se měří od prvního konce
    const at = (p1[1 - m.k] - x.c[1 - m.k]) * k;
    anns.set(m.a.id, { ...rest, view: "sheet", a: p1, b: p2, det, offset: r2(line - at), ...(jog ? { jog } : {}), filled: true, ...(auto ? { covers: [...new Set([...(rest.covers ?? []), auto])] } : {}) } as unknown as DrawingAnnotation);
    if (auto) off.push(auto);
  }
  return { anns, off };
}

export type Detailed = { anns: DrawingAnnotation[]; opts: Partial<DrawingOptions>; res: DrawingResult; made: { label: string; scale: number; view: string; ids: string[] }[] };
type Env = {
  compute: (o: Partial<DrawingOptions>) => Promise<DrawingResult>;
  check: (res: DrawingResult, anns: DrawingAnnotation[], o: Partial<DrawingOptions>) => DimCompleteResult | null;
  missing: (r: DimCompleteResult) => number;
  /** Chytré kóty po změně rozvržení: jaké kóty a volby list opravdu dostane */
  sync: (res: DrawingResult & { smart?: SmartDims }, anns: DrawingAnnotation[], o: Partial<DrawingOptions>) => { anns: DrawingAnnotation[]; opts: Partial<DrawingOptions> };
};

/** založí detaily pro nahuštěné kóty listu; `null` = list je bez nich přehlednější nebo se detail nevejde */
export async function crowdDetails(res0: DrawingResult, opts0: Partial<DrawingOptions>, anns0: readonly DrawingAnnotation[], env: Env): Promise<Detailed | null> {
  let cur: Detailed = { anns: [...anns0], opts: opts0, res: res0, made: [] };
  const tried = new Set<string>();
  while ((cur.opts.details ?? []).length < MAX_DETAILS) {
    const x = crowds(cur.res, cur.anns).find((c) => !tried.has(c.items.map((m) => m.a.id).join()));
    if (!x) break;
    tried.add(x.items.map((m) => m.a.id).join());
    const next = await oneDetail(cur, x, env);
    if (next) cur = next;
  }
  return cur.made.length ? cur : null;
}

/** plocha detailu s kótami jako čáry pro mřížku obsazených míst */
export const frameOf = (p: Vec2, w: number, h: number): DrawingResult["polys"] => Array.from({ length: Math.ceil(h / 3) + 1 }, (_, i) => ({ layer: "thin" as const, pts: [[p[0], Math.min(p[1] + h, p[1] + 3 * i)], [p[0] + w, Math.min(p[1] + h, p[1] + 3 * i)]] as Vec2[] }));

async function oneDetail(cur: Detailed, x: Crowd, env: Env): Promise<Detailed | null> {
  const v = cur.res.views.find((w) => w.key === x.view)!;
  const label = nextDetailLabel(cur.opts as DrawingOptions);
  const before = env.check(cur.res, cur.anns, cur.opts);
  const score = (r: DrawingResult, a: DrawingAnnotation[]) => overlapsAll(withAnnotations(r, a)) + rowHits(r, a).length;
  const n0 = score(cur.res, cur.anns);
  const ids = new Set(x.items.map((m) => m.a.id));
  const off = x.items.flatMap((m) => (m.a.auto ? [m.a.auto] : []));
  const smartOff = [...new Set([...(cur.opts.smartOff ?? []), ...off])];
  // rozvržení, měřítko i formát drží: detail doplňuje hotový list (DetailView.after)
  const o1: Partial<DrawingOptions> = { ...cur.opts, smartOff };
  const r1 = await env.compute(o1).catch((e) => quiet(e, "detail-crowd.rows", null));
  if (!r1 || r1.sheet.name !== cur.res.sheet.name || r1.scaleValue !== cur.res.scaleValue || !cur.res.views.every((w) => r1.views.some((q) => q.key === w.key))) return null;
  const left = env.sync(r1, cur.anns.filter((a) => !ids.has(a.id)), o1).anns;
  // řady pohledu se po odebrání kót srovnají blíž k obrysu
  const packed = packRows(r1, left, { caps: true }, new Set([x.view])).anns;
  const rest = score(r1, packed) <= score(r1, left) ? packed : left;
  const full = withAnnotations(r1, rest);
  const w1 = r1.views.find((q) => q.key === x.view)!;
  const near: Vec2 = [w1.px + (x.c[0] - w1.x0) * w1.s, w1.py + (x.c[1] - w1.y0) * w1.s];
  // izometrii bez pevného místa jde kvůli detailu ve vhodném měřítku posunout
  const ir = o1.isoAt || (o1.details ?? []).some((q) => q.iso) ? undefined : r1.isoRect;
  for (const [scale, shift] of detailScales(r1, v, x).flatMap((k) => [undefined, ...(ir ? [ir] : [])].map((i) => [k, i] as const))) {
    const r = radius(x.r, scale);
    const { room } = layoutDetail(x, scale, r);
    const d = 2 * r * scale;
    // kroužek s písmenem v pohledu potřebuje místo taky
    const q0 = r * v.s + 8;
    const base = { ...full, polys: [...full.polys, ...frameOf([near[0] - q0, near[1] - q0], 2 * q0, 2 * q0)] };
    const occ = occupancy(base, 2, shift ? [shift] : []);
    const [W, H] = [room.l + d + room.r + 4, d + room.b + 13];
    const spot = freeSpot(occ, W, H, near);
    if (!spot) continue;
    const at: Vec2 = [r2(spot[0] + room.l + 2), r2(spot[1] + 11)];
    let iso: DetailView["iso"];
    if (shift) {
      const taken = occupancy({ ...base, polys: [...base.polys, ...frameOf(spot, W, H)] }, 2, [shift]);
      for (const f of [1, 0.8, 0.64]) {
        if (Math.max(shift.w, shift.h) * f < 18) break;
        const p = freeSpot(taken, shift.w * f + 12, shift.h * f + 12, [shift.x + shift.w / 2, shift.y + shift.h / 2]);
        if (!p) continue;
        iso = { x: r2(p[0] + 6), y: r2(p[1] + 6), f };
        break;
      }
      if (!iso) continue;
    }
    const det: DetailView = { id: uid(), label, view: x.view, cx: r2(x.c[0]), cy: r2(x.c[1]), r, scale, at, auto: true, after: true, ...(iso ? { iso } : {}) };
    const o2: Partial<DrawingOptions> = { ...o1, details: [...(cur.opts.details ?? []), det] };
    const res2 = await env.compute(o2).catch((e) => quiet(e, "detail-crowd.detail", null));
    if (!res2) continue;
    const mv = moved({ ...x, c: [det.cx, det.cy] }, scale, r, label);
    const order0 = cur.anns.flatMap((a): DrawingAnnotation[] => {
      const q = mv.anns.get(a.id);
      const kept = rest.find((b) => b.id === a.id);
      return q ? [q] : kept ? [kept] : [];
    });
    const { anns: order, opts } = env.sync(res2, order0, o2);
    const chk = env.check(res2, order, opts);
    if (before && (!chk || env.missing(chk) > env.missing(before) || chk.size.ok < before.size.ok || chk.pos.ok < before.pos.ok)) continue;
    if (score(res2, order) > n0) continue;
    return { anns: order, opts, res: res2, made: [...cur.made, { label, scale, view: x.view, ids: [...ids] }] };
  }
  return null;
}
