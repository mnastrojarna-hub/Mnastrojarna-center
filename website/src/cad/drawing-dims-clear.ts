/**
 * Rozmístění kót bez překryvů (vlna 24, kolo 4 – OPP1-23): kóty, které doplnil `výkres dokótovat` (GUI „Doplnit vše“), a kóta,
 * které `výkres tolerance` prodloužil text o toleranci, se přesunou tam, kde jejich text nepřekrývá obrys pohledu, jiný text,
 * tabulku ani rám – délková kóta do řady mimo obrys pohledu (nejbližší volná řada, obě strany), Ø / R kružnice odkazem ven
 * z obrysu (směr a délka odkazu). Měřené body ani hodnota se nemění, jen odsazení / směr odkazu – kóta pořád měří totéž.
 *
 * Kontrola je táž jako kontrola listu (`OverlapProbe` = kritéria `sheetOverlaps`); přesun se přijme jen tehdy, když ubude
 * překryvů a strážce (kontrola kót, středy oblouků) se nezhorší. Kóta bez překryvu zůstane, kde je.
 */
import { dimsOverViews } from "./w27vykres/spread";
import { ownDeviation } from "./w28sedadlo/dev-geometry";
import { tipOnRing } from "./w28motor/ring-tip";
import { annotationGeometry, placeDevs, type DrawingResult, type DText, type PlacedView } from "./drawing";
import { OverlapProbe, segInBox } from "./drawing-overlaps";
import { dimTextCrossings } from "./drawing-overlaps-dim";
import { allElementOverlaps } from "./w25pravda18/overlap-all";
import { textBox } from "./drawing";
import { segmentsCross } from "./drawing-balloons";
import { annToSheet } from "./drawing";
import { symbolsAsGeometry } from "./drawing-symbols";
import { throughHole } from "./w26vykres/leader-hole";
import { rowScale } from "./w27vykres/rows-outside";
import type { DrawingAnnotation, Vec2 } from "./types";

type DimA = Extract<DrawingAnnotation, { type: "dim" }>;
type CallA = Extract<DrawingAnnotation, { type: "callout" }>;
type Movable = DimA | CallA;
type Seg = [Vec2, Vec2];
/** přesunutá kóta: id, odsazení / směr odkazu před a po */
export type ClearMove = { id: string; from: { offset: number; ang?: number; jog?: number }; to: { offset: number; ang?: number; jog?: number } };

/** první řada kót od obrysu a rozestup řad [mm listu] (ISO 129-1: ≥ 10 mm od obrysu, řady po 7 mm – Chytré kóty stejně) */
const ROW0 = 8;
const ROW = 7;

/** úsečky kóty (vrstva kót, bez výplní šipek) */
function dimSegs(polys: ReturnType<typeof annotationGeometry>["polys"]): Seg[] {
  const out: Seg[] = [];
  for (const p of polys) {
    if (p.layer !== "dim" || p.fill || p.img || p.sym) continue; // značky ↧ ⌴ ⌵ kreslené čarami patří k textu, nejsou čára kóty
    for (let i = 0; i + 1 < p.pts.length; i++) out.push([p.pts[i], p.pts[i + 1]]);
  }
  return out;
}

/** dvě úsečky leží na sobě (rovnoběžné, do 0,8 mm, s překryvem delším než 1 mm) – kótovací čára přes cizí kótovací čáru */
function collinear(a: Seg, b: Seg): boolean {
  const ux = a[1][0] - a[0][0];
  const uy = a[1][1] - a[0][1];
  const L = Math.hypot(ux, uy);
  if (L < 1e-6) return false;
  const vx = b[1][0] - b[0][0];
  const vy = b[1][1] - b[0][1];
  const M = Math.hypot(vx, vy);
  if (M < 1e-6 || Math.abs(ux * vy - uy * vx) / (L * M) > 0.02) return false;
  const d = Math.abs((b[0][0] - a[0][0]) * uy - (b[0][1] - a[0][1]) * ux) / L;
  if (d > 0.8) return false;
  const t = (p: Vec2) => ((p[0] - a[0][0]) * ux + (p[1] - a[0][1]) * uy) / L;
  const lo = Math.max(0, Math.min(t(b[0]), t(b[1])));
  const hi = Math.min(L, Math.max(t(b[0]), t(b[1])));
  return hi - lo > 1;
}

/** kótovací čára délkové kóty na listu: poloha řady a rozsah podél ní (jen vodorovné / svislé) */
function rowOf(base: Pick<DrawingResult, "views">, a: DrawingAnnotation): { k: 0 | 1; at: number; lo: number; hi: number } | null {
  if (a.type !== "dim" || (a.kind !== "horizontal" && a.kind !== "vertical") || (a as { ord?: boolean }).ord || !base.views.some((v) => v.key === a.view)) return null;
  const k = a.kind === "horizontal" ? 1 : 0;
  const A = annToSheet(base.views, a.view, a.a);
  const B = annToSheet(base.views, a.view, a.b);
  return { k, at: A[k] + a.offset, lo: Math.min(A[1 - k], B[1 - k]), hi: Math.max(A[1 - k], B[1 - k]) };
}
/** vlna 26: řady kót blíž než tolik splývají (rozestup řad je 7 mm; „40“ stála 1 mm od „60“) */
const TIGHT = 5;

/** obdélník pohledu na listu [x0, y0, x1, y1] */
function viewRect(v: PlacedView): [number, number, number, number] {
  return [v.px, v.py, v.px + v.w * v.s, v.py + v.h * v.s];
}

/** šikmé směry odkazu (ISO 129-1: odkaz nikdy vodorovně ani svisle – tam vedou osy kružnice) v ° listu (y dolů) */
const ANGS = [45, 135, 225, 315, 30, 60, 120, 150, 210, 240, 300, 330, 15, 75, 105, 165, 195, 255, 285, 345].map((x) => -x);
/** vzdálenost od bodu `C` k okraji obdélníku `R` ve směru `u` (∞ = rovnoběžně a mimo) */
function exitDist(R: [number, number, number, number], C: Vec2, u: Vec2): number {
  const tx = u[0] > 1e-9 ? (R[2] - C[0]) / u[0] : u[0] < -1e-9 ? (R[0] - C[0]) / u[0] : Infinity;
  const ty = u[1] > 1e-9 ? (R[3] - C[1]) / u[1] : u[1] < -1e-9 ? (R[1] - C[1]) / u[1] : Infinity;
  return Math.min(tx, ty);
}

/** kandidáti polohy popisu (šipka zůstane, koleno odkazu jinde – šikmo ven z obrysu) */
function calloutCandidates(base: Pick<DrawingResult, "views">, a: CallA, v: PlacedView): CallA[] {
  const R = viewRect(v);
  const T = annToSheet(base.views, a.view, a.tip);
  const out: CallA[] = [];
  // N22-10 (vlna 26): šipka popisu díry stojí na straně kružnice, odkud odkaz přichází – odkaz nevede přes vnitřek díry
  const ring = (v.ents ?? []).find((e): e is Extract<NonNullable<PlacedView["ents"]>[number], { t: "arc" }> => e.t === "arc" && Math.abs(Math.hypot(a.tip[0] - e.c[0], a.tip[1] - e.c[1]) - e.r) < 1e-2 * Math.max(1, e.r));
  for (const ang of ANGS) {
    const t = (ang * Math.PI) / 180;
    const u: Vec2 = [Math.cos(t), Math.sin(t)];
    if (ring && !tipOnRing(v.ents, ring, u, 1 / v.s)) continue; // výřez v kružnici: šipka by ukazovala do prázdna
    const ex = exitDist(R, T, u);
    const ls = new Set<number>([6, 10, 15]);
    if (Number.isFinite(ex) && ex > 0) for (const m of [5, 10, 16, 23]) ls.add(Math.round((ex + m) * 10) / 10);
    const tip: Vec2 = ring ? [Math.round((ring.c[0] + ring.r * u[0]) * 1e4) / 1e4, Math.round((ring.c[1] + ring.r * u[1]) * 1e4) / 1e4] : a.tip;
    for (const L of ls) out.push({ ...a, tip, at: [tip[0] + (u[0] * L) / v.s, tip[1] + (u[1] * L) / v.s] });
  }
  return out;
}

const dirOf = (ang: number): Vec2 => [Math.cos((ang * Math.PI) / 180), Math.sin((ang * Math.PI) / 180)];
/** směry [° listu] od středu k bodům neúplného oblouku, který kóta Ø / R kótuje; null = celá kružnice, nebo oblouk nenalezen */
function arcAngles(base: Pick<DrawingResult, "views">, v: PlacedView, a: Extract<DimA, { kind: "diameter" | "radius" }>): number[] | null {
  type Arc = Extract<NonNullable<PlacedView["ents"]>[number], { t: "arc" }>;
  const arcs = (v.ents ?? []).filter((e): e is Arc => e.t === "arc" && Math.abs(e.r - a.r) < 1e-3 && Math.hypot(e.c[0] - a.c[0], e.c[1] - a.c[1]) < 1e-3);
  if (!arcs.length || arcs.reduce((n, e) => n + Math.abs(e.da), 0) > Math.PI / 2) return null;
  const C = annToSheet(base.views, a.view, a.c);
  return arcs.flatMap((e) =>
    [0.5, 0.3, 0.7, 0.15, 0.85].map((k) => {
      const t = e.a0 + e.da * k;
      const P = annToSheet(base.views, a.view, [e.c[0] + e.r * Math.cos(t), e.c[1] + e.r * Math.sin(t)]);
      return Math.round((Math.atan2(P[1] - C[1], P[0] - C[0]) * 180e4) / Math.PI) / 1e4;
    }),
  );
}
/** délka odkazové čáry kóty Ø / R na listu – od oblouku, ne od pomyslného pokračování kružnice */
function leaderLen(base: Pick<DrawingResult, "views">, a: Extract<DimA, { kind: "diameter" | "radius" }>): number {
  const v = base.views.find((x) => x.key === a.view);
  const on = v && arcAngles(base, v, a);
  if (!v || !on) return Math.abs(a.offset);
  const r = a.r * v.s;
  const u = dirOf(a.ang);
  const K = [u[0] * (r + a.offset), u[1] * (r + a.offset)];
  return Math.min(...on.map((x) => Math.hypot(K[0] - dirOf(x)[0] * r, K[1] - dirOf(x)[1] * r)));
}
/** odkaz kóty Ø / R delší než tolik mm se zkusí zkrátit, i když nic nepřekrývá */
const LONG_LEADER = 45;

/** kandidáti polohy kóty (týž rozměr, jiné odsazení / směr odkazu); první = dnešní poloha */
function candidates(base: Pick<DrawingResult, "views" | "scaleValue">, a: Movable): Movable[] {
  const v = base.views.find((x) => x.key === a.view);
  if (!v) return [];
  if (a.type === "callout") return calloutCandidates(base, a, v);
  const R = viewRect(v);
  const out: DimA[] = [];
  const push = (c: DimA) => out.push(c);
  if (a.kind === "horizontal" || a.kind === "vertical") {
    if ((a as { ord?: boolean }).ord) return [];
    const k = a.kind === "horizontal" ? 1 : 0;
    const A = annToSheet(base.views, a.view, a.a);
    const B = annToSheet(base.views, a.view, a.b);
    const lo = Math.min(A[k], B[k]);
    const hi = Math.max(A[k], B[k]);
    const line = A[k] + a.offset;
    // řady mimo obrys pohledu na obou stranách
    for (let r = 0; r < 7; r++) {
      push({ ...a, offset: R[k] - (ROW0 + ROW * r) * rowScale() - A[k] });
      push({ ...a, offset: R[k + 2] + (ROW0 + ROW * r) * rowScale() - A[k] });
    }
    // drobný posun uvnitř (text kóty mimo hranu, čára dál u prvku) a těsně u měřených bodů
    for (const d of [-10, -6, -3, 3, 6, 10]) push({ ...a, offset: line + d - A[k] });
    for (const d of [ROW0, ROW0 + ROW]) {
      push({ ...a, offset: lo - d - A[k] });
      push({ ...a, offset: hi + d - A[k] });
    }
    // VER6-PROLIS-TEXT: hodnota se mezi vynášecí čáry nevejde (tloušťka plechu 1,5 ve 2:1 = 3 mm, text 6 mm) – text uprostřed
    // pak leží přes obě měřené hrany (text × geometrie) a v řadě mimo obrys ho kříží vynášecí čáry sousedních kót (text × kóta).
    // Kandidáti i s hodnotou za šipkou na prodloužené kótovací čáře (ISO 129-1), na obě strany, v každé poloze čáry.
    // Q26-02: s úchylkou uložení za popiskem („Ø40 h6 (0/−0,016)“) se počítá šířka popisku i úchylky – jinak úchylka zůstala
    // přes vlastní vynášecí čáru; druhý kandidát posune text o šířku úchylky dál (úchylka za popiskem směrem ke kótě)
    const ts = annotationGeometry(base, [{ ...a, jog: undefined }]).texts;
    const t = ts[0];
    if (t) {
      const b = textBox(t);
      const w = k === 1 ? b[2] - b[0] : b[3] - b[1];
      const devW = ts.slice(1).reduce((m, x) => {
        const d = textBox(x);
        return Math.max(m, k === 1 ? d[2] - d[0] : d[3] - d[1]);
      }, 0);
      const span = Math.abs(B[1 - k] - A[1 - k]);
      if (span < w + (devW ? devW + 1 : 0) + 2) {
        const j = span / 2 + (span > 8 ? 1 : 3.5) + w / 2;
        const js = devW ? [j, j + devW + 1] : [j];
        for (const c of [...out]) for (const s of [-1, 1]) for (const q of js) push({ ...c, jog: Math.round(s * q * 100) / 100 } as DimA);
      }
    }
    return out;
  }
  if (a.kind === "diameter" || a.kind === "radius") {
    const C = annToSheet(base.views, a.view, a.c);
    const r = a.r * v.s;
    const onArc = arcAngles(base, v, a);
    if (onArc) {
      // krátký oblouk velkého poloměru (MO28-23): odkaz jen z oblouku – směr mimo něj vede čáru desítky centimetrů daleko
      const far = Math.max(...onArc.map((ang) => exitDist(R, C, dirOf(ang))).filter((x) => Number.isFinite(x)), r) - r;
      for (const ang of onArc) for (const o of [4, 8, 14, 22, 32, ...(far > 0 && far < 60 ? [far + 4, far + 9, far + 15] : [])]) push({ ...a, ang, offset: Math.round(o * 10) / 10 });
      return out;
    }
    for (const ang of ANGS) {
      const t = (ang * Math.PI) / 180;
      const u: Vec2 = [Math.cos(t), Math.sin(t)];
      // vzdálenost od středu k okraji obdélníku pohledu ve směru odkazu
      const exit = exitDist(R, C, u);
      const offs = new Set<number>([4, 8]);
      if (Number.isFinite(exit) && exit > r) for (const m of [4, 9, 15, 22]) offs.add(Math.round((exit - r + m) * 10) / 10);
      for (const o of offs) push({ ...a, ang, offset: o });
    }
    return out;
  }
  if (a.kind === "angle") {
    // MO28-32: u velkého dílu leží vrchol úhlu daleko od ramen – i větší oblouky a drobný posun kolem dnešního
    // MO28-33: oblouk po 2 mm – úzký úhel (7°) má mezi hranou a cizí kótou volné místo jen pár milimetrů
    const arcs = [8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 31, 35, 40, ...[-14, -9, -5, 5, 9, 14].map((d) => Math.round((a.offset + d) * 10) / 10).filter((o) => o > 40), ...(Math.max(R[2] - R[0], R[3] - R[1]) > 150 ? [46, 60, 78, 100] : [])];
    for (const o of arcs) push({ ...a, offset: o });
    // Q26-02: tentýž úhel ve vrcholovém (protilehlém) sektoru – hodnota se nemění, oblouk a text jsou na druhé straně vrcholu
    for (const o of arcs) push({ ...a, ang: a.ang + 180 > 180 ? a.ang - 180 : a.ang + 180, offset: o });
    return out;
  }
  // šikmá kóta: odsazení po normále na obě strany
  for (const o of [ROW0, ROW0 + ROW, ROW0 + 2 * ROW, ROW0 + 3 * ROW]) {
    push({ ...a, offset: o });
    push({ ...a, offset: -o });
  }
  return out;
}

/** vzdálenost kóty od měřeného prvku (menší = lepší): odsazení řady / délka odkazu */
function spread(base: Pick<DrawingResult, "views">, a: Movable): number {
  if (a.type === "callout") {
    const T = annToSheet(base.views, a.view, a.tip);
    const K = annToSheet(base.views, a.view, a.at);
    const ang = (Math.atan2(K[1] - T[1], K[0] - T[0]) * 180) / Math.PI;
    return Math.hypot(K[0] - T[0], K[1] - T[1]) + Math.abs(((((Math.abs(ang) % 90) + 90) % 90) - 45)) / 30;
  }
  if (a.kind === "horizontal" || a.kind === "vertical") {
    const k = a.kind === "horizontal" ? 1 : 0;
    const A = annToSheet(base.views, a.view, a.a);
    const B = annToSheet(base.views, a.view, a.b);
    const line = A[k] + a.offset;
    // hodnota za šipkou (jog) jen tam, kde uprostřed překáží – při shodě překryvů přednost textu mezi vynášecími čarami
    return Math.min(Math.abs(line - A[k]), Math.abs(line - B[k])) + (a.jog ? 3 : 0);
  }
  if (a.kind === "diameter" || a.kind === "radius") {
    // šikmý odkaz pod 45° je zvyk (ISO 129-1) – mírná přednost
    const d45 = Math.abs(((((Math.abs(a.ang) % 90) + 90) % 90) - 45));
    return leaderLen(base, a) + d45 / 30;
  }
  return Math.abs(a.offset);
}

/** nejvýš `n` různých poloh kóty od nejbližší k prvku (bez ohledu na překryvy – MO28-34, w28motor/yield-dims.ts) */
export function dimPositions(base: Pick<DrawingResult, "views" | "scaleValue">, a: DrawingAnnotation, n: number): DrawingAnnotation[] {
  if (a.type !== "dim") return [];
  return candidates(base, a).map((c) => ({ c, s: spread(base, c) })).sort((x, y) => x.s - y.s).slice(0, n).map((x) => x.c);
}

/** poloha pro hlášení: odsazení řady, u Ø / R / popisu směr [° listu, nahoru kladně] a délka odkazu [mm listu] */
function pose(base: Pick<DrawingResult, "views">, a: Movable): ClearMove["from"] {
  if (a.type === "callout") {
    const T = annToSheet(base.views, a.view, a.tip);
    const K = annToSheet(base.views, a.view, a.at);
    return { offset: Math.round(Math.hypot(K[0] - T[0], K[1] - T[1]) * 10) / 10, ang: Math.round(Math.atan2(K[1] - T[1], K[0] - T[0]) * 1800 / Math.PI) / 10 };
  }
  return { offset: a.offset, ...(a.kind === "diameter" || a.kind === "radius" ? { ang: a.ang } : {}), ...("jog" in a && a.jog ? { jog: a.jog } : {}) };
}

/** přesun kóty / popisu mezi dvěma stavy pro hlášení */
export const poseMove = (base: Pick<DrawingResult, "views">, a: Movable, b: DrawingAnnotation): ClearMove => ({ id: a.id, from: pose(base, a), to: pose(base, b as Movable) });

/**
 * Kóty `ids` bez překryvů: u každé (v pořadí listu) se zkusí kandidáti polohy a vybere ten s nejmenším počtem překryvů textu
 * (pak čar přes texty a přes jiné kótovací čáry, pak nejblíž prvku). `guard(next)` = přesun nesmí zhoršit kontrolu listu
 * (úplnost kót, středy oblouků); false → kóta zůstane, kde byla.
 */
export function clearDims(base: DrawingResult, anns0: readonly DrawingAnnotation[], ids: Iterable<string>, guard?: (next: DrawingAnnotation[]) => boolean): { anns: DrawingAnnotation[]; moved: ClearMove[] } {
  let anns = [...anns0];
  const moved: ClearMove[] = [];
  const want = new Set(ids);
  const F = base.frameRect;
  let sheetDims: Seg[] | undefined;
  let views: ReturnType<typeof dimsOverViews> | undefined;
  const overView: ReturnType<typeof dimsOverViews> = (view, segs) => (views ??= dimsOverViews(base))(view, segs);
  for (const id of anns0.map((a) => a.id).filter((x) => want.has(x))) {
    const i = anns.findIndex((a) => a.id === id);
    const a = anns[i];
    if (!a || (a.type !== "dim" && a.type !== "callout") || (a.type === "dim" && a.text)) continue;
    const others = anns.filter((_, k) => k !== i);
    // Q26-02: texty jako na listu – značky ↧ ⌴ ⌵ se kreslí čarami a text popisu se tím rozdělí a posune (`symbolsAsGeometry`
    // jako `withAnnotations`); sonda dřív měřila nerozdělený text a kontrola listu pak hlásila překryv, který sonda neviděla
    const agO0 = annotationGeometry(base, others);
    const agO = symbolsAsGeometry({ ...agO0, texts: placeDevs(base.texts, agO0, base.polys) });
    const ctxTexts: DText[] = [...base.texts, ...agO.texts];
    // čáry ostatních poznámek v sondě jako v kontrole listu: kóty (text kóty přes cizí kótu je překryv – R4O1-12) i tenké
    // čáry poznámek (osy, značky středů), přes které by přesunutý text jinak padl
    const probe = new OverlapProbe({ polys: base.polys, texts: ctxTexts, balloons: base.balloons, tables: base.tables, frameRect: base.frameRect }, agO.polys);
    const ctxDims: Seg[] = [...(sheetDims ??= dimSegs(base.polys)), ...dimSegs(agO.polys)];
    const rows = others.flatMap((o) => rowOf(base, o) ?? []);
    const score = (c: Movable, own2 = false): [number, number, number] => {
      const g0 = annotationGeometry(base, [c]);
      const g = symbolsAsGeometry({ ...g0, texts: placeDevs(ctxTexts, g0, base.polys) });
      const t = g.texts;
      const segs = dimSegs(g.polys);
      let cross = probe.lineHits(segs);
      // kótovací čára na cizí kótovací čáře (jen úsečky ve směru kóty – pomocné čáry z téže hrany se kryjí běžně)
      const k = c.type !== "dim" ? -1 : c.kind === "horizontal" ? 0 : c.kind === "vertical" ? 1 : -1;
      const along = (s: Seg) => k >= 0 && Math.abs(s[1][1 - k] - s[0][1 - k]) < 1e-6;
      for (const s of segs) for (const o of ctxDims) if ((along(s) && collinear(s, o)) || segmentsCross(s[0], s[1], o[0], o[1])) cross++;
      // cizí kótovací / pomocná čára přes text kóty
      for (const x of t) {
        const b = textBox(x);
        const r: [number, number, number, number] = [b[0] + 0.2, b[1] + 0.2, b[2] - 0.2, b[3] - 0.2];
        if (ctxDims.some(([p, q]) => segInBox(p, q, r))) cross++;
      }
      // čára / šipka této kóty přes tělo textu jiné kóty – stejné kritérium jako kontrola listu (R4O1-12)
      const over = dimTextCrossings({ polys: g.polys, texts: ctxTexts }).length;
      // Q26-02: text / úchylka kóty přeťatá VLASTNÍ vynášecí čarou (krátká kóta, úhel s malým obloukem, úchylka za popiskem) –
      // kontrola listu to hlásí jako „text kóty × vlastní vynášecí čára“, rozmístění to dřív nevidělo a kótu nechalo být
      const own = allElementOverlaps({ polys: g.polys, texts: t }).filter((h) => h.kind === "text-ext").length;
      // … a texty téže poznámky přes sebe (popis díry přes značku své skupiny děr „A“ u kružnice)
      let self = 0;
      const ts = t.filter((x) => x.s.trim());
      const tb = ts.map((x) => textBox(x));
      for (let p = 0; p < tb.length; p++) for (let q = p + 1; q < tb.length; q++) if (!(own2 && ownDeviation(ts[p], ts[q])) && tb[p][0] + 0.25 < tb[q][2] - 0.25 && tb[q][0] + 0.25 < tb[p][2] - 0.25 && tb[p][1] + 0.25 < tb[q][3] - 0.25 && tb[q][1] + 0.25 < tb[p][3] - 0.25) self++;
      const row = rowOf(base, c);
      const tight = row ? rows.filter((o) => o.k === row.k && Math.abs(o.at - row.at) > 0.8 && Math.abs(o.at - row.at) < TIGHT && Math.min(o.hi, row.hi) - Math.max(o.lo, row.lo) > 1).length : 0;
      // MO28-28: kóta mimo list je horší než překryv na něm – papír ani soubor ji nenese (plný list ji dřív nechal 20 cm za rámem)
      const off = F && [...g.polys.flatMap((p) => p.pts), ...t.filter((x) => x.s.trim()).flatMap((x) => { const b = textBox(x); return [[b[0], b[1]], [b[2], b[3]]] as Vec2[]; })].some(([x, y]) => x < F.x || y < F.y || x > F.x + F.w || y > F.y + F.h) ? 3 : 0;
      return [probe.textHits(t) + over + own + self + tight + off + (overView(c.view, segs) ? 1 : 0), cross, spread(base, c)];
    };
    const better = (x: [number, number, number], y: [number, number, number]) => x[0] !== y[0] ? x[0] < y[0] : x[1] !== y[1] ? x[1] < y[1] : x[2] < y[2] - 1e-6;
    // LT28-29: vlastní úchylky těsně za popiskem se nejdřív počítají jako překryv (šířka popisku je odhad – kóta si tím vezme
    // volnější místo); když tak lepší poloha není, hledá se znovu jako v kontrole listu, která je za překryv nebere
    for (const own2 of [false, true]) {
      const now = score(a, own2);
      const long = a.type === "dim" && (a.kind === "diameter" || a.kind === "radius") && leaderLen(base, a) > LONG_LEADER;
      if (!now[0] && !long) break; // text kóty se nepřekrývá – kóta zůstane, kde ji dal návrh / uživatel
      const ranked = candidates(base, a)
        .map((c) => ({ c, s: score(c, own2) }))
        .filter((x) => x.s[0] < now[0] || (long && x.s[0] === now[0] && x.s[2] < now[2] - 10))
        .sort((x, y) => (better(x.s, y.s) ? -1 : better(y.s, x.s) ? 1 : 0));
      // vlna 26 (B6): odkaz popisu přes jinou díru jen tehdy, když bez něj překryv odstranit nejde
      const view = a.type === "callout" ? base.views.find((x) => x.key === a.view) : undefined;
      if (view) {
        const bad = new Map(ranked.map((x) => [x, x.c.type === "callout" && throughHole(view, x.c)]));
        ranked.sort((x, y) => Number(bad.get(x)) - Number(bad.get(y)));
      }
      let done = false;
      for (const { c } of ranked) {
        const next = anns.map((b, k) => (k === i ? c : b));
        if (guard && !guard(next)) continue;
        anns = next;
        moved.push({ id, from: pose(base, a), to: pose(base, c) });
        done = true;
        break;
      }
      if (done) break;
    }
  }
  return { anns, moved };
}
