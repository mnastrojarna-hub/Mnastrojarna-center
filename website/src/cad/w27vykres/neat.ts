/**
 * Úklid po ruční změně délkové kóty (vlna 27, VM27-11) – vložení, odsazení, zarovnání do řady i tažení:
 *  - `takeOver`     – vlastní kóta téhož rozměru nahradí kótu, kterou list vygeneroval sám (ISO 129-1: rozměr jen jednou),
 *  - `slideTexts`   – hodnota kóty uhne ose, obrysu a cizím popisům podél své kótovací čáry (`jog`),
 *  - `roomForRows`  – řada kót, která leží přes jiný pohled, rám nebo razítko: pohledy se rozestoupí (`rowPads` listu); když
 *                     na to list nemá místo, řekne se proč a rozvržení zůstane.
 */
import { annotationGeometry, type DimAnn, type DrawingOptions, type DrawingResult, type PlacedView, type Poly } from "../drawing";
import { dimSameMeaning } from "../drawing-dimdup";
import { onVertex } from "../drawing-dim-attach";
import { isAuxDim } from "../dim-tol";
import { splitSuffix } from "../dim-suffix";
import { boxesOverlap, textBox, type Box } from "../drawing-symbols";
import { tr } from "../i18n";
import type { DrawingAnnotation, Vec2 } from "../types";
import { dimTextSize } from "./dim-look";
import { dimRow } from "./rows-outside";
import { clash, cuts, shapeName, viewHull } from "./spread";
import { quiet } from "../w28hlaseni/quiet";

type Lin = Extract<DrawingAnnotation, { type: "dim" }> & { kind: "horizontal" | "vertical"; a: Vec2; b: Vec2; offset: number; jog?: number; snap?: ("v" | "e" | "")[]; edge?: boolean; geo?: boolean };
const isLin = (a: DrawingAnnotation): a is Lin => a.type === "dim" && (a.kind === "horizontal" || a.kind === "vertical") && !a.ord;
const r2 = (x: number) => Math.round(x * 100) / 100;

// ------------------------------------------------------------------------------------------------ zdvojený rozměr

/** vlastní kóta `a` převezme vygenerované kóty téhož rozměru: jejich klíče si pamatuje (`covers`), aby se po jejím smazání vrátily */
export function takeOver(views: readonly PlacedView[], anns: readonly DrawingAnnotation[], a: DrawingAnnotation): { ann: DrawingAnnotation; twins: DrawingAnnotation[] } {
  if (a.type !== "dim" || a.auto || isAuxDim(a)) return { ann: a, twins: [] };
  const twins = dimSameMeaning(views, anns, a).filter((b) => b.type === "dim" && !!b.auto && !isAuxDim(b) && !(b as { ord?: boolean }).ord);
  // stejný pohled a směr: nová kóta převezme i měřená místa (středy děr, vrcholy) a zůstane v řadě, kam ji uživatel dal;
  // z jiného pohledu nahradí vygenerovanou jen kóta přichycená oběma konci k vrcholům – jinak by díl přišel o polohu prvku
  const own = isLin(a) ? (a as Lin) : undefined;
  const here = own && twins.find((t): t is Lin => isLin(t) && t.view === own.view && t.kind === own.kind);
  if (!here && !(a as { snap?: string[] }).snap?.every((s) => s === "v")) return { ann: a, twins: [] };
  // vlastní kóta hrany proti kótě bez vazby: zůstane, jak je – se změněnou hranou půjde dál
  const loose = here && (a as { edge?: boolean }).edge && !here.snap && !here.edge && !here.geo;
  if (here && !loose) {
    const m = a as Lin;
    const k = m.kind === "horizontal" ? 1 : 0;
    const s = views.find((v) => v.key === a.view)?.s ?? 1;
    const { snap: _s, edge: _e, geo: _g, ...rest } = m as Lin & { snap?: unknown; edge?: unknown; geo?: unknown };
    void [_s, _e, _g];
    const t = here;
    // vygenerovaná kóta celkového rozměru vazbu na geometrii nemá: vlastní kóta přichycená k vrcholům si ji na jejích bodech nechá, jinak by
    // po změně modelu zůstala viset na starých bodech
    const pv = views.find((v) => v.key === a.view);
    const tie = !!(_s || _e || _g) && !(t.snap || t.edge || t.geo) && !!pv && onVertex(pv, t.a) && onVertex(pv, t.b);
    a = { ...rest, a: t.a, b: t.b, offset: r2(m.offset + (m.a[k] - t.a[k]) * s), ...(t.snap ? { snap: t.snap } : tie ? { snap: ["v", "v"] } : {}), ...(t.edge ? { edge: true } : {}), ...(t.geo ? { geo: true } : {}) } as DimAnn;
  }
  const n = { ...a, covers: [...new Set([...(a.covers ?? []), ...twins.map((t) => t.auto!)])] } as DimAnn;
  // co na vygenerované kótě nastavil uživatel, nesmí s ní zmizet
  for (const t of twins as DimAnn[]) {
    n.tolerance ??= t.tolerance;
    n.role ??= t.role;
    n.places ??= t.places;
    n.rev ??= t.rev;
    n.tolShow ??= t.tolShow;
    if (n.suffix === undefined && n.text === undefined && splitSuffix(t).user.trim()) n.suffix = splitSuffix(t).user;
  }
  for (const k of ["tolerance", "role", "places", "rev", "tolShow"] as const) if (n[k] === undefined) delete n[k];
  return { ann: n, twins };
}

/** volby listu po vložení / smazání kót: `off` = už negenerovat, `back` = znovu generovat (jejich náhrada zmizela) */
export function smartKeys(o: Partial<DrawingOptions>, off: readonly string[], back: readonly string[]): Partial<DrawingOptions> {
  const gone = new Set(back);
  const list = [...new Set([...(o.smartOff ?? []), ...off])].filter((k) => !gone.has(k));
  return { ...o, smartOff: list, ...(back.length ? { smartGen: undefined } : {}) };
}
/** klíče vygenerovaných kót, které smazané vlastní kóty nahrazovaly */
export const coveredBy = (gone: readonly DrawingAnnotation[]): string[] => gone.flatMap((a) => (a as { covers?: string[] }).covers ?? []);

// ------------------------------------------------------------------------------------------------ text mimo osu a obrys

const segs = (p: Poly): [Vec2, Vec2][] => (p.fill || p.img ? [] : p.pts.slice(1).map((q, i) => [p.pts[i], q]));
const corners = (b: Box): Vec2[] => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
/** okolo textu na novém místě zůstane kousek vzduchu */
const airy = (b: Box, d: number): Box => ({ x0: b.x0 - d, x1: b.x1 + d, y0: b.y0 - d, y1: b.y1 + d });
const OUTLINE = new Set<Poly["layer"]>(["visible", "center", "thin"]);

/**
 * hodnoty kót `ids`, které leží na ose, obrysu nebo cizím textu, na nejbližší volné místo mezi šipkami; `touch` = jen hodnoty,
 * které mají cizí text blíž než tolik mm (dvě čísla těsně nad sebou se čtou jako jedno), a jen na místo úplně volné
 */
export function slideTexts(base: DrawingResult, anns0: readonly DrawingAnnotation[], ids: Iterable<string>, touch?: number): { anns: DrawingAnnotation[]; moved: string[] } {
  let anns = [...anns0];
  const moved: string[] = [];
  const lines = base.polys.filter((p) => OUTLINE.has(p.layer)).flatMap(segs);
  for (const id of new Set(ids)) {
    const a = anns.find((x) => x.id === id);
    if (!a || !isLin(a)) continue;
    const others = annotationGeometry(base, anns.filter((x) => x.id !== id));
    const all = [...lines, ...others.polys.filter((p) => p.layer !== "dim").flatMap(segs)];
    const dims = others.polys.filter((p) => p.layer === "dim").flatMap(segs);
    const words = [...base.texts, ...others.texts].map((t) => textBox(t));
    const own = (jog: number) => annotationGeometry(base, [{ ...a, jog }]).texts.map((t) => textBox(t));
    const free = (boxes: Box[], strict: boolean, air = 0.45) => boxes.every((b0) => {
      const b = airy(b0, air);
      const c = corners(b);
      return !all.some(([p, q]) => cuts(p, q, c, 0.05)) && !words.some((w) => boxesOverlap(b, w)) && !(strict && dims.some(([p, q]) => cuts(p, q, c, 0.05)));
    });
    const now = own(a.jog ?? 0);
    if (!now.length || (touch === undefined ? free(now, false, 0) : !now.some((b) => words.some((w) => boxesOverlap(airy(b, touch), w))))) continue;
    const v = base.views.find((x) => x.key === a.view);
    const k = a.kind === "horizontal" ? 0 : 1;
    const span = Math.abs(a.b[k] - a.a[k]) * (v?.s ?? 1);
    const zero = own(0);
    const [lo, hi] = k ? [Math.min(...zero.map((b) => b.y0)), Math.max(...zero.map((b) => b.y1))] : [Math.min(...zero.map((b) => b.x0)), Math.max(...zero.map((b) => b.x1))];
    const room = (span - (hi - lo)) / 2 - 3.5; // šipky zůstanou vidět
    const tries = [0, ...Array.from({ length: Math.max(0, Math.floor(room / 0.5)) }, (_, i) => (i + 1) / 2).flatMap((d) => [d, -d])];
    const jog = tries.find((d) => free(own(d), true, touch)) ?? (touch === undefined ? tries.find((d) => free(own(d), false)) : undefined);
    if (jog === undefined || jog === (a.jog ?? 0)) continue;
    anns = anns.map((x) => (x.id === id ? ({ ...a, jog: jog || undefined } as DrawingAnnotation) : x));
    moved.push(id);
  }
  return { anns: moved.length ? anns : [...anns0], moved };
}

// ------------------------------------------------------------------------------------------------ řady mezi pohledy

type Side = "l" | "t" | "r" | "b";
type Pads = NonNullable<DrawingOptions["rowPads"]>;
type Hit = { a: Lin; side: Side; need: number; over: string };
/** řady kót `ids` (čára i hodnota), které leží přes jiný pohled, rám, razítko nebo tabulku */
export function rowHits(res: DrawingResult, anns: readonly DrawingAnnotation[], ids?: ReadonlySet<string>): Hit[] {
  const hulls: { k: string; h: Vec2[] }[] = [
    ...res.views.filter((v) => v.w > 0 && v.h > 0).map((v) => ({ k: shapeName(v.key), h: viewHull(v) })),
    ...(res.details ?? []).map((d) => ({ k: shapeName(`detail:${d.label}`), h: corners({ x0: d.x, y0: d.y, x1: d.x + d.w, y1: d.y + d.h }) })),
    ...(res.titleBlock ? [{ k: tr("razítko"), h: corners({ x0: res.titleBlock.x, y0: res.titleBlock.y, x1: res.titleBlock.x + res.titleBlock.w, y1: res.titleBlock.y + res.titleBlock.h }) }] : []),
    ...(res.tables ?? []).map((t) => ({ k: tr("tabulka"), h: corners({ x0: t.x, y0: t.y, x1: t.x + t.w, y1: t.y + t.h }) })),
  ];
  const F = res.frameRect;
  return anns.flatMap((a): Hit[] => {
    if (!isLin(a) || (ids && !ids.has(a.id))) return [];
    const v = res.views.find((x) => x.key === a.view);
    if (!v) return [];
    const q = dimRow(v, a);
    if (q.dist <= 0) return []; // řada uvnitř vlastního pohledu
    const h = a.kind === "horizontal";
    // hodnota stojí nad čarou / vlevo od ní
    const text = 1.2 + dimTextSize();
    const [n0, n1] = [q.pos - text, q.pos + 0.5];
    const s = h ? { x0: q.from, x1: q.to, y0: n0, y1: n1 } : { x0: n0, x1: n1, y0: q.from, y1: q.to };
    // celý pruh od obrysu vlastního pohledu k řadě: ani vynášecí čáry nesmějí vést přes sousední pohled
    const near = q.side > 0 ? q.pos - q.dist : q.pos + q.dist;
    const [m0, m1] = [Math.min(n0, near), Math.max(n1, near)];
    const strip = corners(h ? { x0: q.from, x1: q.to, y0: m0, y1: m1 } : { x0: m0, x1: m1, y0: q.from, y1: q.to });
    const over = hulls.find((x) => x.k !== shapeName(v.key) && clash(strip, x.h))?.k ?? (F && (s.x0 < F.x || s.y0 < F.y || s.x1 > F.x + F.w || s.y1 > F.y + F.h) ? tr("rám listu") : null);
    if (!over) return [];
    return [{ a, side: h ? (q.side < 0 ? "t" : "b") : q.side < 0 ? "l" : "r", need: q.dist + (q.side < 0 ? text : 0.5) + 2, over }];
  });
}

export type RoomResult = { /** nové volby listu a jeho výpočet (null = rozvržení se nemění) */ next: { opts: Partial<DrawingOptions>; res: DrawingResult } | null; /** řady, pro které místo není: id kóty a přes co leží */ blocked: { id: string; over: string }[]; made: string[]; /** pohledy se vrátily blíž */ back?: boolean };
/**
 * Místo pro řady kót `ids`: pohledy se rozestoupí jen tehdy, když zůstane formát, měřítko i všechny pohledy. Rozestup se počítá
 * vždy znovu od základního rozvržení – když řada místo už nepotřebuje, pohledy se vrátí k sobě (`back`).
 */
export async function roomForRows(compute: (o: Partial<DrawingOptions>) => Promise<DrawingResult>, res: DrawingResult, opts: Partial<DrawingOptions>, anns: readonly DrawingAnnotation[], ids: Iterable<string>): Promise<RoomResult> {
  const mine = new Set(ids);
  const now = rowHits(res, anns);
  const first = now.filter((h) => mine.has(h.a.id));
  const blocked = first.map((h) => ({ id: h.a.id, over: h.over }));
  if (!first.length && !opts.rowPads) return { next: null, blocked: [], made: [] };
  const was = new Set(now.filter((h) => !mine.has(h.a.id)).map((h) => h.a.id));
  const fits = (r: DrawingResult | null): r is DrawingResult =>
    !(!r || r.sheet.w !== res.sheet.w || r.sheet.h !== res.sheet.h || Math.abs(r.scaleValue - res.scaleValue) > 1e-9 || r.warnings.length > res.warnings.length || res.views.some((v) => !r.views.some((w) => w.key === v.key && Math.abs(w.s - v.s) < 1e-9)));
  const same = (a: Pads, b: Pads) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
  let pads: Pads = {};
  let r: DrawingResult | null = opts.rowPads ? await compute({ ...opts, rowPads: undefined }).catch((bug0) => quiet(bug0, "neat.r", null)) : res;
  for (let i = 0; i < 4; i++) {
    if (!fits(r)) break;
    // místo musí mít i ostatní řady, které ho dosud měly
    const hits = rowHits(r, anns).filter((h) => !was.has(h.a.id));
    if (!hits.length) {
      if (same(pads, opts.rowPads ?? {})) break;
      return { next: { opts: { ...opts, rowPads: Object.keys(pads).length ? pads : undefined }, res: r }, blocked: [], made: first.map((h) => h.a.id), back: !first.length };
    }
    const n: Pads = { ...pads };
    for (const h of hits) n[h.a.view] = { ...n[h.a.view], [h.side]: r2(Math.max(n[h.a.view]?.[h.side] ?? 0, h.need) + (i ? 8 : 0)) };
    pads = n;
    r = await compute({ ...opts, rowPads: pads }).catch((bug0) => quiet(bug0, "neat.roomForRows", null));
  }
  return { next: null, blocked, made: [] };
}

/** proč řada kót nemá místo (protokol i hláška v okně) */
export const blockedText = (label: string, over: string) => tr("řada kóty {0} leží přes: {1} – list pro ni nemá místo. Zmenšete odsazení, zvolte větší formát nebo menší měřítko.", label, over);
export const roomText = (back?: boolean) => (back ? tr("pohledy se vrátily blíž k sobě, řady kót už tolik místa nepotřebují") : tr("pohledy se rozestoupily, aby se řada kót vešla mezi ně"));
