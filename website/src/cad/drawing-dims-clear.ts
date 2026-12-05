/**
 * Rozmístění kót bez překryvů (vlna 24, kolo 4 – OPP1-23): kóty, které doplnil `výkres dokótovat` (GUI „Doplnit vše“), a kóta,
 * které `výkres tolerance` prodloužil text o toleranci, se přesunou tam, kde jejich text nepřekrývá obrys pohledu, jiný text,
 * tabulku ani rám – délková kóta do řady mimo obrys pohledu (nejbližší volná řada, obě strany), Ø / R kružnice odkazem ven
 * z obrysu (směr a délka odkazu). Měřené body ani hodnota se nemění, jen odsazení / směr odkazu – kóta pořád měří totéž.
 *
 * Kontrola je táž jako kontrola listu (`OverlapProbe` = kritéria `sheetOverlaps`); přesun se přijme jen tehdy, když ubude
 * překryvů a strážce (kontrola kót, středy oblouků) se nezhorší. Kóta bez překryvu zůstane, kde je.
 */
import { annotationGeometry, placeDevs, type DrawingResult, type DText, type PlacedView } from "./drawing";
import { OverlapProbe, segInBox } from "./drawing-overlaps";
import { dimTextCrossings } from "./drawing-overlaps-dim";
import { textBox } from "./drawing";
import { segmentsCross } from "./drawing-balloons";
import { annToSheet } from "./drawing";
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
    if (p.layer !== "dim" || p.fill || p.img) continue;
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
  for (const ang of ANGS) {
    const t = (ang * Math.PI) / 180;
    const u: Vec2 = [Math.cos(t), Math.sin(t)];
    const ex = exitDist(R, T, u);
    const ls = new Set<number>([6, 10, 15]);
    if (Number.isFinite(ex) && ex > 0) for (const m of [5, 10, 16, 23]) ls.add(Math.round((ex + m) * 10) / 10);
    for (const L of ls) out.push({ ...a, at: [a.tip[0] + (u[0] * L) / v.s, a.tip[1] + (u[1] * L) / v.s] });
  }
  return out;
}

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
      push({ ...a, offset: R[k] - ROW0 - ROW * r - A[k] });
      push({ ...a, offset: R[k + 2] + ROW0 + ROW * r - A[k] });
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
    const t = annotationGeometry(base, [{ ...a, jog: undefined }]).texts[0];
    if (t) {
      const b = textBox(t);
      const w = k === 1 ? b[2] - b[0] : b[3] - b[1];
      const span = Math.abs(B[1 - k] - A[1 - k]);
      if (span < w + 2) {
        const j = span / 2 + (span > 8 ? 1 : 3.5) + w / 2;
        for (const c of [...out]) for (const s of [-1, 1]) push({ ...c, jog: Math.round(s * j * 100) / 100 } as DimA);
      }
    }
    return out;
  }
  if (a.kind === "diameter" || a.kind === "radius") {
    const C = annToSheet(base.views, a.view, a.c);
    const r = a.r * v.s;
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
    for (const o of [8, 12, 16, 22, 28, 35]) push({ ...a, offset: o });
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
    return Math.abs(a.offset) + d45 / 30;
  }
  return Math.abs(a.offset);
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

/**
 * Kóty `ids` bez překryvů: u každé (v pořadí listu) se zkusí kandidáti polohy a vybere ten s nejmenším počtem překryvů textu
 * (pak čar přes texty a přes jiné kótovací čáry, pak nejblíž prvku). `guard(next)` = přesun nesmí zhoršit kontrolu listu
 * (úplnost kót, středy oblouků); false → kóta zůstane, kde byla.
 */
export function clearDims(base: DrawingResult, anns0: readonly DrawingAnnotation[], ids: Iterable<string>, guard?: (next: DrawingAnnotation[]) => boolean): { anns: DrawingAnnotation[]; moved: ClearMove[] } {
  let anns = [...anns0];
  const moved: ClearMove[] = [];
  const want = new Set(ids);
  for (const id of anns0.map((a) => a.id).filter((x) => want.has(x))) {
    const i = anns.findIndex((a) => a.id === id);
    const a = anns[i];
    if (!a || (a.type !== "dim" && a.type !== "callout") || (a.type === "dim" && a.text)) continue;
    const others = anns.filter((_, k) => k !== i);
    const agO = annotationGeometry(base, others);
    const ctxTexts: DText[] = [...base.texts, ...placeDevs(base.texts, agO)];
    // čáry ostatních poznámek v sondě jako v kontrole listu: kóty (text kóty přes cizí kótu je překryv – R4O1-12) i tenké
    // čáry poznámek (osy, značky středů), přes které by přesunutý text jinak padl
    const probe = new OverlapProbe({ polys: [...base.polys, ...agO.polys], texts: ctxTexts, balloons: base.balloons, tables: base.tables, frameRect: base.frameRect });
    const ctxDims: Seg[] = [...dimSegs(base.polys), ...dimSegs(agO.polys)];
    const score = (c: Movable): [number, number, number] => {
      const g = annotationGeometry(base, [c]);
      const t = placeDevs(ctxTexts, g);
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
      return [probe.textHits(t) + over, cross, spread(base, c)];
    };
    const better = (x: [number, number, number], y: [number, number, number]) => x[0] !== y[0] ? x[0] < y[0] : x[1] !== y[1] ? x[1] < y[1] : x[2] < y[2] - 1e-6;
    const now = score(a);
    if (!now[0]) continue; // text kóty se nepřekrývá – kóta zůstane, kde ji dal návrh / uživatel
    const ranked = candidates(base, a)
      .map((c) => ({ c, s: score(c) }))
      .filter((x) => x.s[0] < now[0])
      .sort((x, y) => (better(x.s, y.s) ? -1 : better(y.s, x.s) ? 1 : 0));
    for (const { c } of ranked) {
      const next = anns.map((b, k) => (k === i ? c : b));
      if (guard && !guard(next)) continue;
      anns = next;
      moved.push({ id, from: pose(base, a), to: pose(base, c) });
      break;
    }
  }
  return { anns, moved };
}
