/**
 * LT28-07 – z popisu draku běžné díly MCADu: skici řezů, šablonování, dutina, válce. Nic se nepeče do sítě, každý díl jde
 * dál upravovat. Díly jsou kreslené na svém místě v letadle; pohyblivé části otáčí až poloha komponenty kolem jejich osy.
 */
import { emptyAssembly, eulerXYZ, partComponent } from "../assembly";
import { tr } from "../i18n";
import { emptyDoc, type AsmComponent, type CadDoc, type Feature, type Placement, type SketchEntity, type SketchPlane, type Vec3 } from "../types";
import { nameOf, cutAt, FIT, GAP, RAD, ringAt, spanOf, stations, type Body, type Craft, type Ctrl, type Cut, type Pod, type Ring, type Station, type Surf, type V3 } from "./craft";
import { hinge, inset, outline, type Kind, type Outline } from "./shape";

/** skupina dílů ve výpisu hmotností; zapíše se ke komponentě */
export type Group = "body" | "wing" | "tail" | "ctrl" | "pod" | "engine" | "gear" | "mass";
export const groupName = (g: Group): string => ({ body: tr("Trup"), wing: tr("Křídlo"), tail: tr("Ocasní plochy"), ctrl: tr("Kormidla a klapky"), pod: tr("Gondoly a stojiny"), engine: tr("Motory"), gear: tr("Podvozek"), mass: tr("Zadané hmoty") })[g];
/** id prvku, který dělá dutinu: co odebral, by v plném dílu zůstalo (výpis plné a skutečné hmotnosti) */
export const HOLLOW = "dutina";

class Maker {
  f: Feature[] = [];
  private n = 0;
  add(name: string, body: object, hollow = false): string {
    const id = `${hollow ? HOLLOW : "d"}${++this.n}`;
    this.f.push({ id, name, ...body } as Feature);
    return id;
  }
  sketch(plane: SketchPlane, entities: object[], name?: string): string {
    return this.add(name ?? tr("Skica {0}", this.f.filter((x) => x.type === "sketch").length + 1), { type: "sketch", plane, entities: entities.map((e, i) => ({ id: `e${i + 1}`, ...e })) as SketchEntity[] });
  }
  /** `body` = samostatné těleso dílu (úseky plochy se dotýkají žebry a neslévají se) */
  loft(ids: string[], mode: "new" | "add" | "cut", name: string, body?: string, hollow = false): void {
    this.add(name, { type: "loft", sketchIds: ids, ruled: true, mode, ...(body ? { body } : {}) }, hollow);
  }
}

const base = (name: "XY" | "XZ" | "YZ", offset: number): SketchPlane => ({ kind: "base", name, offset });

/** skica řezu plochy; `m` = −1 levá strana */
function drawCut(k: Maker, f: Surf, c: Cut, o: Outline, m: 1 | -1): string {
  const v = f.kind === "vtail";
  const P = ([x, n]: readonly [number, number]): [number, number] => (v ? [c.le[0] + x, c.le[1] + n] : [c.le[0] + x, c.le[2] + n]);
  const plane = v ? base("XY", c.le[2]) : base("XZ", -m * c.le[1]);
  if (o.k === "front") {
    const p = o.pts.map(P);
    return k.sketch(plane, [{ type: "spline", points: p, closed: false, smooth: true }, { type: "line", a: p[p.length - 1], b: p[0] }]);
  }
  const [u, l, n] = [o.up.map(P), o.lo.map(P).reverse(), P(o.nose)];
  return k.sketch(plane, [
    { type: "spline", points: u, closed: false, smooth: true },
    { type: "line", a: u[u.length - 1], b: l[0] },
    { type: "spline", points: l, closed: false, smooth: true },
    { type: "arc", a: l[l.length - 1], b: n, c: u[0] },
  ]);
}

/** kus plochy mezi dvěma řezy, dutý se stěnou `skin` a s žebry na koncích */
function slab(k: Maker, f: Surf, sts: Station[], seg: number, s0: number, s1: number, kind: (c: Cut) => Kind, m: 1 | -1, name: string, trim?: () => void): void {
  const cuts = [cutAt(sts, s0, seg), cutAt(sts, s1, seg)];
  k.loft(cuts.map((c) => drawCut(k, f, c, outline(c, kind(c)), m)), "new", name, name);
  trim?.();
  const e0 = cutAt(sts, s0 + f.skin, seg);
  const e1 = cutAt(sts, s1 - f.skin, seg);
  // obrys stěny se bere z koncových řezů téže přímkové plochy, aby se dutina nekřížila s povrchem
  const inner = [e0, e1].map((c) => inset(c, kind(c), f.skin));
  if (inner[0] && inner[1]) k.loft([e0, e1].map((c, i) => drawCut(k, f, c, inner[i]!, m)), "cut", tr("Dutina – {0}", name), undefined, true);
}

const ringSketch = (k: Maker, r: Ring, grow: number, cy = 0): string => {
  const [rx, ry] = [r.w / 2 + grow, r.h / 2 + grow];
  // elipsa jako hladká uzavřená křivka: jeden hladký pás místo desítek obloukových plošek (odchylka do 0,01 %)
  const oval = Array.from({ length: 24 }, (_, i): [number, number] => [cy + rx * Math.cos((i * Math.PI) / 12), r.z + ry * Math.sin((i * Math.PI) / 12)]);
  return k.sketch(base("YZ", r.x), [Math.abs(rx - ry) < 1e-6 ? { type: "circle", cx: cy, cy: r.z, r: rx } : { type: "spline", points: oval, closed: true, smooth: true }]);
};

/** trup nebo jeho obalový nástroj: přímkové pásy mezi řezy drží přesně zadané obrysy */
function bodyLoft(k: Maker, b: Body, grow: number, mode: "new" | "cut", name: string, x0 = -Infinity, x1 = Infinity): void {
  const all = b.rings.filter((r) => r.x > x0 + 1 && r.x < x1 - 1);
  const ends = [x0, x1].filter(Number.isFinite).map((x) => ringAt(b, x));
  const rs = [...all, ...ends].sort((p, q) => p.x - q.x);
  k.loft(rs.map((r) => ringSketch(k, r, grow)), mode, name);
}

export type Piece = { s0: number; s1: number; seg: number; ctrl?: Ctrl };
/** rozdělení plochy po délce: zlomy úseků a konce pohyblivých částí */
export function pieces(c: Craft, f: Surf): Piece[] {
  const sts = stations(c, f);
  const L = spanOf(f);
  const mine = c.ctrls.filter((x) => x.on === f.kind);
  const marks = [...new Set([...sts.map((s) => s.s), ...mine.flatMap((x) => [(x.from / 100) * L, (x.to / 100) * L])].map((v) => Math.round(v * 1000) / 1000))].sort((a, b) => a - b);
  const out: Piece[] = [];
  for (let i = 1; i < marks.length; i++) {
    const [s0, s1] = [marks[i - 1], marks[i]];
    if (s1 - s0 < 1) continue;
    const mid = (s0 + s1) / 2;
    let seg = 0;
    while (seg < sts.length - 2 && mid > sts[seg + 1].s) seg++;
    out.push({ s0, s1, seg, ctrl: mine.find((x) => mid > (x.from / 100) * L && mid < (x.to / 100) * L) });
  }
  return out;
}

/** zadní stěna pevné části před pohyblivou (podíl tětivy) */
export const rearOf = (c: Cut, depth: number): number => {
  const h = 1 - depth / 100;
  return h - (hinge(c, h).r * 1.03 + GAP) / c.chord;
};
export const fixedKind = (p: Piece) => (c: Cut): Kind => ({ k: "front", to: p.ctrl ? rearOf(c, p.ctrl.depth) : 1 });

export type Hinge = { a: V3; dir: V3; gap: number };
/** osa otáčení pohyblivé části (pravá strana) a mezera na koncích, aby se při krajní výchylce nedotkla sousedů */
export function hingeOf(c: Craft, x: Ctrl): Hinge {
  const f = c.surfs.find((s) => s.kind === x.on)!;
  const sts = stations(c, f);
  const L = spanOf(f);
  const at3 = (s: number): { p: V3; chord: number } => {
    const q = cutAt(sts, s);
    const h = hinge(q, 1 - x.depth / 100);
    return { p: f.kind === "vtail" ? [q.le[0] + h.o[0], q.le[1] + h.o[1], q.le[2]] : [q.le[0] + h.o[0], q.le[1], q.le[2] + h.o[1]], chord: q.chord };
  };
  const [p, q] = [at3((x.from / 100) * L), at3((x.to / 100) * L)];
  const d = q.p.map((v, i) => v - p.p[i]) as V3;
  const n = Math.hypot(...d);
  const dir = d.map((v) => v / n) as V3;
  const along = f.kind === "vtail" ? dir[2] : dir[1];
  const big = Math.max(Math.abs(x.min), Math.abs(x.max), Math.abs(x.defl)) * RAD;
  const reach = (Math.max(p.chord, q.chord) * x.depth) / 100;
  // konce jsou v rovinách řezů, osa je šikmá: natočením se konec posune po rozpětí
  const shift = reach * Math.sqrt(Math.max(0, 1 - along * along)) * (along * (1 - Math.cos(big)) + 0.16 * Math.sin(big));
  return { a: p.p, dir, gap: GAP + shift };
}

/** poloha komponenty otočené o úhel kolem osy v prostoru */
export function turned(a: V3, d: V3, deg: number): Placement {
  const [c, s] = [Math.cos(deg * RAD), Math.sin(deg * RAD)];
  const [x, y, z] = d;
  const t = 1 - c;
  const R = [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c] as Parameters<typeof eulerXYZ>[0];
  const q = [0, 1, 2].map((i) => a[i] - (R[3 * i] * a[0] + R[3 * i + 1] * a[1] + R[3 * i + 2] * a[2])) as Vec3;
  return { position: q, rotation: eulerXYZ(R) };
}

/** úhel otočení kolem osy (osa pravé strany zrcadlená na levou; kladný smysl = odtoková hrana dolů) */
function placeCtrl(x: Ctrl, h: Hinge, m: 1 | -1): Placement {
  if (!x.defl) return { position: [0, 0, 0], rotation: [0, 0, 0] };
  // křidélko + = pravé nahoru, levé dolů; směrovka + = odtoková hrana doleva
  const deg = x.kind === "aileron" ? -m * x.defl : x.kind === "rudder" ? -x.defl : x.defl;
  return turned([h.a[0], m * h.a[1], h.a[2]], x.on === "vtail" ? h.dir : ([m * h.dir[0], h.dir[1], m * h.dir[2]] as V3), deg);
}

/** kde (po délce křídla) leží souřadnice y */
const alongWing = (c: Craft, f: Surf, y: number) => Math.abs(y) - f.at[1];

/** obal křídla kolem místa y jako odečítaný nástroj (stojina, podvozek) */
function wingTool(k: Maker, c: Craft, y: number, half: number, grow: number): void {
  const f = c.surfs.find((s) => s.kind === "wing");
  if (!f) return;
  const sts = stations(c, f);
  const L = spanOf(f);
  const s = alongWing(c, f, y);
  const m = y < 0 ? -1 : 1;
  const lo = Math.max(0, s - half);
  const hi = Math.min(L, s + half);
  for (const p of pieces(c, f)) {
    const [a, b] = [Math.max(lo, p.s0), Math.min(hi, p.s1)];
    if (b - a < 1) continue;
    // stačí spodní strana křídla: před náběžnou hranou pokračuje rovně, nahoře se zavře nad křídlem
    const ids = [cutAt(sts, a, p.seg), cutAt(sts, b, p.seg)].map((q) => {
      const P = (x: number): [number, number] => [q.le[0] + x * q.chord, q.le[2] + q.p(x, false)[1] - grow];
      const low = Array.from({ length: 11 }, (_, i) => P(0.02 + 0.06 * i));
      const top = q.le[2] + 0.4 * q.chord;
      const nose: [number, number] = [q.le[0] - 0.6 * q.chord, low[0][1]];
      const end = low[low.length - 1];
      return k.sketch(base("XZ", -m * q.le[1]), [
        { type: "spline", points: low, closed: false, smooth: true },
        { type: "line", a: end, b: [end[0], top] },
        { type: "line", a: [end[0], top], b: [nose[0], top] },
        { type: "line", a: [nose[0], top], b: nose },
        { type: "line", a: nose, b: low[0] },
      ]);
    });
    k.loft(ids, "cut", tr("Dosednutí na křídlo"));
  }
}

const podRings = (p: Pod, list: [number, number][], at: V3 = [0, 0, 0]): Ring[] => list.map(([s, r]) => ({ x: at[0] + s * p.len, w: r * p.d, h: r * p.d, z: at[2] }));
const COWL: [number, number][] = [[0, 0.86], [0.04, 0.93], [0.12, 0.98], [0.3, 1], [0.5, 0.97], [0.75, 0.86], [1, 0.7]];
const DUCT: [number, number][] = [[0, 0.79], [0.06, 0.76], [0.2, 0.78], [0.5, 0.78], [0.75, 0.72], [1, 0.64]];
const loftRings = (k: Maker, rs: Ring[], grow: number, mode: "new" | "add" | "cut", name: string, cy = 0, hollow = false) => k.loft(rs.map((r) => ringSketch(k, r, grow, cy)), mode, name, undefined, hollow);

function podDoc(p: Pod): Feature[] {
  const k = new Maker();
  loftRings(k, podRings(p, COWL), 0, "new", tr("Vnější plášť"));
  const s = p.skin / p.len;
  const lerp = (t: [number, number][], x: number): number => {
    let i = 1;
    while (i < t.length - 1 && t[i][0] < x) i++;
    return t[i - 1][1] + ((t[i][1] - t[i - 1][1]) * (x - t[i - 1][0])) / (t[i][0] - t[i - 1][0]);
  };
  const clip = (t: [number, number][]): [number, number][] => [[2 * s, lerp(t, 2 * s)], ...t.filter(([x]) => x > 3 * s && x < 1 - 3 * s), [1 - 2 * s, lerp(t, 1 - 2 * s)]];
  loftRings(k, podRings(p, DUCT), 0, "cut", tr("Průchod vzduchu"));
  // dutina mezi vnějším pláštěm a kanálem: mezikruží v každém řezu
  const ring = [...new Set([...clip(COWL), ...clip(DUCT)].map(([x]) => x))].sort((x, y) => x - y);
  k.loft(ring.map((x) => k.sketch(base("YZ", x * p.len), [lerp(COWL, x) * p.d / 2 - p.skin, lerp(DUCT, x) * p.d / 2 + p.skin].map((r) => ({ type: "circle", cx: 0, cy: 0, r })))), "cut", tr("Dutina pláště"), undefined, true);
  return k.f;
}

function engineDoc(p: Pod): Feature[] {
  const k = new Maker();
  loftRings(k, podRings(p, [[0.1, 0.04], [0.15, 0.2], [0.2, 0.3], [0.45, 0.42], [0.8, 0.4], [1.08, 0.2]]), 0, "new", tr("Jádro motoru"));
  k.add(tr("Dmychadlo"), { type: "cylinder", radius: 0.37 * p.d, height: 0.05 * p.len, position: [0.2 * p.len, 0, 0], axis: "X", mode: "add" });
  return k.f;
}

/** stojina mezi gondolou a křídlem: svislá souměrná plocha seříznutá pláštěm gondoly a spodkem křídla */
function pylonDoc(c: Craft, p: Pod, y: number): Feature[] | null {
  const f = c.surfs.find((s) => s.kind === "wing");
  if (!f) return null;
  const s = alongWing(c, f, y);
  if (s < 0 || s > spanOf(f)) return null;
  const q = cutAt(stations(c, f), s);
  const mid = (x: number): number => q.le[2] + (q.p(x, true)[1] + q.p(x, false)[1]) / 2;
  const top = mid(0.3);
  const z0 = p.at[2] + 0.4 * p.d;
  if (top - z0 < 100) return null;
  const xa = p.at[0] + 0.28 * p.len;
  const xb = p.at[0] + 1.02 * p.len;
  const ta = q.le[0] + 0.06 * q.chord;
  const tb = q.le[0] + 0.5 * q.chord;
  const st: Surf = { kind: "vtail", at: [xa, y, z0], chord: xb - xa, foil: "0008", twist: 0, skin: 5, segs: [{ len: top - z0, chord: tb - ta, sweep: Math.atan2(ta - xa, top - z0) / RAD, dihedral: 0, twist: 0, foil: "0008" }] };
  const k = new Maker();
  slab(k, st, stations(c, st), 0, 0, top - z0, () => ({ k: "front", to: 1 }), 1, tr("Stojina"), () => {
    // stojina je úzká: stačí hřbet gondoly protažený do stran
    const ridge = podRings(p, COWL, p.at).map((r): [number, number] => [r.x, r.z + r.h / 2 + FIT]);
    const [x0, x1, low] = [ridge[0][0], ridge[ridge.length - 1][0], p.at[2] - p.d];
    const w = 0.1 * (xb - xa);
    k.loft([y - w, y + w].map((v) => k.sketch(base("XZ", -v), [{ type: "polyline", points: [[x0, low], ...ridge, [x1 + p.len, ridge[ridge.length - 1][1]], [x1 + p.len, low]], closed: true }])), "cut", tr("Dosednutí na gondolu"));
    wingTool(k, c, y, 0.045 * (xb - xa), FIT);
  });
  return k.f;
}

function surfDoc(c: Craft, f: Surf, m: 1 | -1): Feature[] {
  const k = new Maker();
  const sts = stations(c, f);
  pieces(c, f).forEach((p, i) => {
    let trim: (() => void) | undefined;
    if (!i && c.body) {
      // kořen dosedá na trup: co je uvnitř trupu, se odečte
      const b = c.body;
      const q = cutAt(sts, p.s0, p.seg);
      const r = ringAt(b, q.le[0] + q.chord / 2);
      const inside = f.kind === "vtail" ? q.le[2] < r.z + r.h / 2 : q.le[1] < r.w / 2;
      if (inside) trim = () => bodyLoft(k, b, FIT, "cut", tr("Dosednutí na trup"), Math.max(b.rings[0].x + 1, q.le[0] - 1500), Math.min(b.rings[b.rings.length - 1].x - 1, q.le[0] + q.chord + 1500));
    }
    slab(k, f, sts, p.seg, p.s0, p.s1, fixedKind(p), m, tr("Úsek {0}", i + 1), trim);
  });
  return k.f;
}

function ctrlDoc(c: Craft, x: Ctrl, m: 1 | -1): Feature[] {
  const k = new Maker();
  const f = c.surfs.find((s) => s.kind === x.on)!;
  const sts = stations(c, f);
  const L = spanOf(f);
  const h = hingeOf(c, x);
  const s0 = (x.from / 100) * L + h.gap;
  const s1 = (x.to / 100) * L - h.gap;
  let seg = 0;
  while (seg < sts.length - 2 && (s0 + s1) / 2 > sts[seg + 1].s) seg++;
  slab(k, { ...f, skin: x.skin || f.skin / 2 }, sts, seg, s0, s1, () => ({ k: "aft", from: 1 - x.depth / 100 }), m, tr("Těleso"));
  const n = Math.abs(f.kind === "vtail" ? h.dir[2] : h.dir[1]);
  const end = h.a.map((v, i) => v + (h.dir[i] * (s1 - s0)) / n) as V3;
  const pt = (p: V3) => ({ kind: "xyz", p: [p[0], m * p[1], p[2]] });
  k.add(tr("Osa otáčení"), { type: "datumAxis", def: { kind: "twoPoints", a: pt(h.a), b: pt(end) }, length: s1 - s0 });
  return k.f;
}

/** dutý trup: vnější a vnitřní obrysy po stejných řezech */
function bodyDoc(b: Body): Feature[] {
  const k = new Maker();
  bodyLoft(k, b, 0, "new", tr("Vnější tvar"));
  const [r0, r1] = [b.rings[0].x, b.rings[b.rings.length - 1].x];
  // na zaoblené přídi je stěna šikmo k řezu: v řezu se kreslí větší, aby kolmo vyšla zadaná
  const inner = [ringAt(b, r0 + b.skin), ...b.rings.slice(1, -1), ringAt(b, r1 - b.skin)].map((r) => {
    const e = 50;
    const [p, q] = [ringAt(b, r.x - e), ringAt(b, r.x + e)];
    const g = Math.abs(q.w - p.w) / (2 * Math.max(1, q.x - p.x));
    const t = b.skin * Math.hypot(1, g);
    return { ...r, w: Math.max(10, r.w - 2 * t), h: Math.max(10, r.h - 2 * t) };
  });
  k.loft(inner.map((r) => ringSketch(k, r, 0)), "cut", tr("Dutina trupu"), undefined, true);
  return k.f;
}

function gearLeg(c: Craft, g: Craft["gears"][0], y: number): Feature[] {
  const k = new Maker();
  const under = c.body ? ringAt(c.body, g.at[0]) : null;
  const onBody = !!under && Math.abs(y) < under.w / 2 - g.leg;
  const wing = c.surfs.find((s) => s.kind === "wing");
  let top: number;
  const near = [-0.5, 0, 0.5].flatMap((u) => [-0.5, 0, 0.5].map((v) => [u * g.leg, v * g.leg]));
  // noha končí rovně těsně pod nejnižším místem trupu nebo křídla nad ní
  if (onBody) top = Math.min(...near.map(([u, v]) => { const e = ringAt(c.body!, g.at[0] + u); return e.z - (e.h / 2) * Math.sqrt(Math.max(0, 1 - ((y + v) / (e.w / 2)) ** 2)); }));
  else {
    const q = wing && alongWing(c, wing, y) >= 0 && alongWing(c, wing, y) <= spanOf(wing) ? cutAt(stations(c, wing), alongWing(c, wing, y)) : null;
    const x = q ? (g.at[0] - q.le[0]) / q.chord : -1;
    const p = q ? pieces(c, wing!).find((w) => alongWing(c, wing!, y) >= w.s0 && alongWing(c, wing!, y) <= w.s1) : undefined;
    const rear = q && p ? (fixedKind(p)(q) as { to: number }).to : 0;
    if (!q || x < 0.08 || x > rear - (0.5 * g.leg) / q.chord) throw new Error(tr("podvozek {0}: noha v x {1}, y {2} mm není pod trupem ani pod pevnou částí křídla (ta je v x {3} až {4})", g.id, Math.round(g.at[0]), Math.round(y), q ? Math.round(q.le[0] + 0.08 * q.chord) : "–", q ? Math.round(q.le[0] + rear * q.chord) : "–"));
    top = Math.min(...near.map(([u, v]) => { const e = cutAt(stations(c, wing!), Math.max(0, Math.min(spanOf(wing!), alongWing(c, wing!, y) + v))); return e.le[2] + e.p(Math.max(0.02, (g.at[0] + u - e.le[0]) / e.chord), false)[1]; }));
  }
  top -= FIT;
  const r = g.leg / 2;
  const cyl = (name: string, radius: number, height: number, position: V3, axis: "X" | "Y" | "Z", mode: "new" | "add") => k.add(name, { type: "cylinder", radius, height, position, axis, mode });
  cyl(tr("Noha"), r, top - g.at[2], [g.at[0], y, g.at[2]], "Z", "new");
  const rows = g.n / 2;
  const pitch = g.d * 1.12;
  const len = (rows - 1) * pitch;
  if (rows > 1) cyl(tr("Nosník kol"), r * 0.8, len + r, [g.at[0] - len / 2 - r / 2, y, g.at[2]], "X", "add");
  const half = r + 60 + g.w;
  for (let i = 0; i < rows; i++) cyl(tr("Náprava {0}", i + 1), r * 0.5, 2 * half + 40, [g.at[0] - len / 2 + i * pitch, y - half - 20, g.at[2]], "Y", "add");
  return k.f;
}

function wheelDoc(g: Craft["gears"][0]): Feature[] {
  const k = new Maker();
  const [R, r, w] = [g.d / 2, (g.leg / 4) + 1, g.w / 2];
  const e = Math.min(w * 0.7, 0.18 * R);
  const p: [number, number][] = [[r, -w * 0.6], [0.5 * R, -w * 0.6], [0.56 * R, -w], [R - e, -w], [R, -w + e], [R, w - e], [R - e, w], [0.56 * R, w], [0.5 * R, w * 0.6], [r, w * 0.6]];
  const s = k.sketch(base("XY", 0), [{ type: "polyline", points: p, closed: true }]);
  k.add(tr("Kolo"), { type: "revolve", sketchId: s, angle: 360, axis: "y", mode: "new" });
  return k.f;
}

const BALL = 100;

/** celý drak jako sestava */
export function buildCraft(c: Craft): CadDoc {
  const comps: AsmComponent[] = [];
  const put = (name: string, features: Feature[], group: Group, o: { color?: string; material?: string; massEach?: number; at?: Partial<Placement>; free?: boolean } = {}) => {
    const id = `k${comps.length + 1}`;
    const doc: CadDoc = { ...emptyDoc(name), kind: "part", features, material: o.material ?? c.material, ...(o.massEach ? { massEach: o.massEach } : {}), ...(o.color ? { color: o.color } : {}) };
    comps.push({ ...partComponent(doc, o.at ?? {}, { fixed: !o.free, color: o.color, group: groupName(group) }), id });
  };
  const side = (m: 1 | -1, base0: string) => (m > 0 ? tr("{0} – pravá strana", base0) : tr("{0} – levá strana", base0));
  if (c.body) put(tr("Trup"), bodyDoc(c.body), "body", { color: "#dfe3e8" });
  const label = { wing: tr("Křídlo"), htail: tr("Vodorovná ocasní plocha"), vtail: tr("Svislá ocasní plocha") };
  const sides = (f: { kind: string }): (1 | -1)[] => (f.kind === "vtail" ? [1] : [1, -1]);
  for (const f of c.surfs) for (const m of sides(f)) put(f.kind === "vtail" ? label[f.kind] : side(m, label[f.kind]), surfDoc(c, f, m), f.kind === "wing" ? "wing" : "tail", { color: f.kind === "wing" ? "#c3cad3" : "#b3bcc7" });
  for (const x of c.ctrls) {
    const h = hingeOf(c, x);
    for (const m of sides({ kind: x.on })) put(x.on === "vtail" ? nameOf(x.id) : side(m, nameOf(x.id)), ctrlDoc(c, x, m), "ctrl", { color: "#e03930", at: placeCtrl(x, h, m), free: true });
  }
  for (const p of c.pods) {
    const ys = p.at[1] ? [p.at[1], -p.at[1]] : [0];
    const cowl = podDoc(p);
    const core = p.engine ? engineDoc(p) : null;
    for (const y of ys) {
      const at = { position: [p.at[0], y, p.at[2]] as Vec3 };
      put(tr("Gondola {0}", p.id), cowl, "pod", { color: "#9aa7b5", at });
      if (core) put(tr("Motor {0} (náhradní tvar)", p.id), core, "engine", { massEach: p.engine, color: "#6c6d6f", at });
      const py = pylonDoc(c, p, y);
      if (py) put(side(y > 0 ? 1 : -1, tr("Stojina {0}", p.id)), py, "pod", { color: "#8f9cab" });
    }
  }
  for (const g of c.gears) {
    if (g.up) continue;
    const wheel = wheelDoc(g);
    for (const y of g.at[1] ? [g.at[1], -g.at[1]] : [0]) {
      put(tr("Noha podvozku {0}", nameOf(g.id)), gearLeg(c, g, y), "gear", { material: "ocel", color: "#7d8a99", ...(g.legKg ? { massEach: g.legKg } : {}) });
      const rows = g.n / 2;
      for (let i = 0; i < rows; i++) for (const s of [1, -1]) put(tr("Kolo {0}", nameOf(g.id)), wheel, "gear", { massEach: g.wheelKg, material: "pryz", color: "#272425", at: { position: [g.at[0] + (i - (rows - 1) / 2) * g.d * 1.12, y + s * (g.leg / 2 + 30 + g.w / 2), g.at[2]] } });
    }
  }
  const points: Mass[] = [...c.masses, ...c.gears.filter((g) => g.up).map((g) => ({ id: tr("Podvozek {0} zasunutý", nameOf(g.id)), kg: (g.legKg || 0) + g.n * g.wheelKg, at: g.at, pair: g.at[1] !== 0 }))];
  for (const q of points) for (const y of q.pair && q.at[1] ? [q.at[1], -q.at[1]] : [q.at[1]]) {
    const k = new Maker();
    k.add(tr("Bod hmoty"), { type: "sphere", radius: BALL, position: [0, 0, 0], mode: "new" });
    put(nameOf(q.id), k.f, "mass", { massEach: q.pair && q.at[1] ? q.kg / 2 : q.kg, color: "#e0b24a", at: { position: [q.at[0], y, q.at[2]] } });
  }
  return { ...emptyAssembly(c.name), components: comps, material: c.material, generator: { kind: "airframe", params: { text: c.text } } };
}
type Mass = Craft["masses"][0];
