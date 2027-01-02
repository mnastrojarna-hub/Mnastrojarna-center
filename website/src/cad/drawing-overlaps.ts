/**
 * Kontrola čitelnosti celého listu (vlna 22, bod 17; kritik M7) – čistý modul bez jádra nad hotovým listem (výsledek
 * jádra + poznámky a kóty listu z `withAnnotations`).
 *
 * Dřív se kontroloval jen překryv nové / upravené poznámky s jiným textem a přesah rámu (drawing-marks.ts). Teď všechny
 * dvojice, které dělají list nečitelným:
 * - balónek × balónek, balónek × text / kóta, balónek × tabulka / razítko, balónek × rám, balónek × geometrie pohledu;
 * - odkazová čára × cizí balónek; křížení odkazových čar (počítá se zvlášť – „křížení odkazů“);
 * - odkazová čára × kotva jiné pozice (blíž než 1 mm – nejde poznat, ke které komponentě vede) a odkazová čára × kóta
 *   (kótovací, pomocná čára nebo text kóty / poznámky) – vlna 22, bod 17, kolo 6 (dřív „0“ i s odkazem 0,14 mm od cizí kotvy);
 * - text × text (kóty × kóty, poznámky × kóty …) mimo tabulky; text × geometrie pohledu (poznámka / kóta přes obrys);
 * - tabulka (kusovník, tabulka děr, pružin, revizí, razítko) × geometrie pohledu; text přes rám listu.
 * - text × osa (vlna 24, kolo 6 – R4O1-13): středová / osová čára (vrstva „center“) přes text kóty nebo popisu (ISO 128 –
 *   čára textem neprochází; dřív „Překryvy 0“, i když osa kola přetínala „Ø40“ a „22,8“).
 * Výsledek: počty po druzích, místa (obdélníky na listu pro značky v GUI) a rada. „Překryvy 0“ smí hlásit jen tato kontrola
 * nad skutečným listem (greens: bez kontroly se píše „nezkontrolováno“).
 */
import type { DrawingResult, DText } from "./drawing";
import { textBox } from "./drawing";
import { countCrossings, segmentHitsCircle, segmentsCross } from "./drawing-balloons";
import { tr } from "./i18n";
import type { Vec2 } from "./types";
import { dimLines, dimTextCrossings, type DimLines } from "./drawing-overlaps-dim";
import { textOverlapTip } from "./w25mcpx/overlap-tip";
import { spreadHits } from "./w27vykres/spread";
import { sharedLines } from "./w28vykresy2/shared-line";
import { LINE_GAP, dimsOnTables, segInZone, tableZones, textsOnLines } from "./w28nalezy/sheet-hits";
import { allElementOverlaps } from "./w25pravda18/overlap-all";
import { SegIndex, splitSheet } from "./w28rychlost/seg-index";
import { calloutsOnHatch, calloutTextHits, hiddenLeaders, unitId } from "./w27vykres/callout-hits";

export type OverlapKind = "balloon-balloon" | "balloon-text" | "balloon-table" | "balloon-frame" | "balloon-geometry" | "leader-balloon" | "leader-anchor" | "leader-dim" | "text-text" | "text-geometry" | "text-axis" | "table-geometry" | "text-frame" | "table-frame" | "text-dim" | "text-ext" | "dim-dim" | "leader-hidden" | "mark-dim" | "view-view" | "dim-view" | "mark-view" | "mark-mark" | "dim-table";
export const OVERLAP_KINDS: OverlapKind[] = ["balloon-balloon", "balloon-text", "balloon-table", "balloon-frame", "balloon-geometry", "leader-balloon", "leader-anchor", "leader-dim", "text-text", "text-geometry", "text-axis", "table-geometry", "text-frame", "table-frame", "text-dim", "text-ext", "dim-dim", "leader-hidden", "mark-dim", "view-view", "dim-view", "mark-view", "mark-mark", "dim-table"];
/** odkazová čára vede blíž než toto ke kotvě jiné pozice → nejde poznat, ke které komponentě patří [mm listu] */
export const LEADER_ANCHOR_GAP = 1;
export type OverlapHit = { kind: OverlapKind; /** obdélník místa na listu [x0, y0, x1, y1] (mm, y dolů) */ at: [number, number, number, number]; /** co se překrývá (číslo pozice, text) */ what: string };
export type SheetOverlaps = {
  total: number;
  byKind: Partial<Record<OverlapKind, number>>;
  hits: OverlapHit[];
  /** křížení odkazových čar pozic (dvojice) */
  crossings: number;
  /** pozice na listu (počet) */
  balloons: number;
};

type Box = [number, number, number, number];
const shrink = (b: Box, d: number): Box => [b[0] + d, b[1] + d, b[2] - d, b[3] - d];
const hit = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const inside = (a: Box, b: Box) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3];
const rbox = (r: { x: number; y: number; w: number; h: number }): Box => [r.x, r.y, r.x + r.w, r.y + r.h];
const union = (a: Box, b: Box): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];

let lastGeo: { list: DrawingResult["polys"]; index: SegIndex } | null = null;
/** mřížka hran pohledů; táž geometrie s jinými kótami (rozmístění zkouší desítky poloh) se nepočítá znovu */
function geoIndex(polys: DrawingResult["polys"]): SegIndex {
  const list = polys.filter((p) => !(p.fill || p.img || (p.layer !== "visible" && p.layer !== "thin" && !p.rev)));
  if (lastGeo && lastGeo.list.length === list.length && lastGeo.list.every((p, i) => p === list[i])) return lastGeo.index;
  const index = new SegIndex();
  for (const p of list) for (let i = 0; i + 1 < p.pts.length; i++) index.add(p.pts[i], p.pts[i + 1]);
  lastGeo = { list, index };
  return index;
}

/** středové / osové čáry listu (vrstva „center“) – úsečky s obdélníkem pro rychlé vyřazení (vd1 – R4O1-13) */
function axisSegs(polys: DrawingResult["polys"]): { a: Vec2; b: Vec2; box: Box }[] {
  const out: { a: Vec2; b: Vec2; box: Box }[] = [];
  for (const p of polys) {
    if (p.fill || p.img || p.layer !== "center") continue;
    for (let i = 0; i + 1 < p.pts.length; i++) {
      const [a, b] = [p.pts[i], p.pts[i + 1]];
      out.push({ a, b, box: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])] });
    }
  }
  return out;
}
/** čára řezu A–A (vlna 26) – text kóty se jí vyhýbá jako ose */
const cutSegs = (polys: DrawingResult["polys"]) => axisSegs(polys.filter((p) => p.layer === "cut").map((p) => ({ ...p, layer: "center" as const })));
const axisHit = (segs: readonly { a: Vec2; b: Vec2; box: Box }[], g: Box) => segs.some((x) => x.box[0] <= g[2] && x.box[2] >= g[0] && x.box[1] <= g[3] && x.box[3] >= g[1] && segInBox(x.a, x.b, g));

/** vzdálenost bodu `c` od úsečky ab a parametr nejbližšího bodu (0 = a, 1 = b) */
function segPointDist(a: Vec2, b: Vec2, c: Vec2): { dist: number; t: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy;
  const t = L2 > 1e-12 ? Math.max(0, Math.min(1, ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / L2)) : 0;
  return { dist: Math.hypot(a[0] + dx * t - c[0], a[1] + dy * t - c[1]), t };
}

/** úsečka protíná obdélník (Liang–Barsky) */
export function segInBox(a: Vec2, b: Vec2, r: [number, number, number, number]): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const clip = (p: number, q: number) => {
    if (Math.abs(p) < 1e-12) return q >= 0;
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  return clip(-dx, a[0] - r[0]) && clip(dx, r[2] - a[0]) && clip(-dy, a[1] - r[1]) && clip(dy, r[3] - a[1]) && t0 <= t1;
}

/** čáry rámu, které vedou z okraje listu dovnitř rámu (centrovací značky ISO 5457): jeden konec uvnitř rámu, druhý v okraji listu */
function frameMarks(polys: DrawingResult["polys"], fr: Box): [Vec2, Vec2][] {
  const inFrame = (p: Vec2) => p[0] > fr[0] + 0.3 && p[0] < fr[2] - 0.3 && p[1] > fr[1] + 0.3 && p[1] < fr[3] - 0.3;
  const outside = (p: Vec2) => p[0] < fr[0] - 0.3 || p[0] > fr[2] + 0.3 || p[1] < fr[1] - 0.3 || p[1] > fr[3] + 0.3;
  const marks: [Vec2, Vec2][] = [];
  for (const p of polys) {
    if (p.layer !== "frame" || p.fill || p.img) continue;
    // jeden konec uvnitř rámu, druhý v okraji listu (ne na čáře rámu – čáry tabulek u rámu na ní končí)
    for (let i = 0; i + 1 < p.pts.length; i++) {
      const [a, b] = [p.pts[i], p.pts[i + 1]];
      if ((inFrame(a) && outside(b)) || (inFrame(b) && outside(a))) marks.push([a, b]);
    }
  }
  return marks;
}

/** texty, které se s textem `i` mohou krýt (pořadí za ním, vzestupně) – stovky značek děr přes mřížku 20 mm (RZ28-08) */
function textPairs(boxes: readonly Box[]): (i: number) => number[] {
  if (boxes.length < 60) return (i) => boxes.slice(i + 1).map((_, k) => i + 1 + k);
  const C = 20;
  const cells = new Map<number, number[]>();
  const each = (b: Box, f: (k: number) => void) => {
    for (let x = Math.floor(b[0] / C); x <= Math.floor(b[2] / C); x++) for (let y = Math.floor(b[1] / C); y <= Math.floor(b[3] / C); y++) f(x * 65536 + y);
  };
  boxes.forEach((b, i) => each(b, (k) => {
    const l = cells.get(k);
    if (l) l.push(i);
    else cells.set(k, [i]);
  }));
  return (i) => {
    const out = new Set<number>();
    each(boxes[i], (k) => { for (const j of cells.get(k) ?? []) if (j > i) out.add(j); });
    return [...out].sort((a, b) => a - b);
  };
}

/** kreslený znak (↧ ⌴ ⌵) stojí v mezeře mezi dvěma kusy téhož popisu – hrana skrz něj je také překryv (vlna 26) */
function symbolGap(t: DText, texts: readonly DText[]): Box | null {
  if (!t.u?.startsWith("callout:") || t.rotate) return null;
  const b = textBox(t);
  for (const x of texts) {
    if (x === t || x.u !== t.u || x.y !== t.y || x.size !== t.size || x.rotate) continue;
    const d = textBox(x)[0] - b[2];
    if (d > 0.5 && d < 6) return [b[2], b[1] + 0.35, textBox(x)[0], b[3] - 0.35];
  }
  return null;
}

/** Překryvy na hotovém listu (výsledek jádra po `withAnnotations`). */
export function sheetOverlaps(res0: Pick<DrawingResult, "polys" | "texts" | "balloons" | "tables" | "frameRect" | "zones"> & Partial<Pick<DrawingResult, "views" | "details" | "isoRect" | "marks" | "dimView">>): SheetOverlaps {
  // velký list: holé hrany pohledů jsou už v mřížce z převzetí, zbytek kontroly prochází jen ostatní čáry (VE28-02)
  const big = splitSheet(res0.polys);
  const { texts: allTexts, balloons: bal0, tables: tab0, frameRect, zones, views, details, isoRect, marks, dimView } = res0;
  const res = big ? { polys: big.rest, texts: allTexts, balloons: bal0, tables: tab0, frameRect, zones, views, details, isoRect, marks, dimView, edges: big.index } : res0;
  const hits: OverlapHit[] = [];
  const push = (kind: OverlapKind, at: Box, what: string) => hits.push({ kind, at: at.map((v) => Math.round(v * 10) / 10) as Box, what });
  const balloons = (res.balloons ?? []).filter((b) => b.a && b.r);
  const tables = (res.tables ?? []).map((t) => ({ kind: t.kind, box: rbox(t) }));
  const frame = res.frameRect ? rbox(res.frameRect) : null;
  // geometrie pohledů: viditelné hrany (pravoúhlé pohledy) a tenké čáry izometrie, mimo tabulky a razítko
  const loud = geoIndex(res.polys);
  const geo = big ? { near: (b: Box) => [...loud.near(b), ...big.index.near(b)] } : loud;
  const axes = new SegIndex();
  for (const x of axisSegs(res.polys)) axes.add(x.a, x.b);
  // čára řezu A–A × texty (vlna 26) – mimo její vlastní písmena
  const cuts = cutSegs(res.polys);
  const inTable = (b: Box) => tables.some((t) => inside(shrink(b, 0.3), t.box));
  const isBalloonText = (t: DText) => balloons.some((b) => Math.abs(t.x - b.x) < 0.01 && Math.abs(t.y - (b.y + 1.3)) < 0.01 && t.s === String(b.pos));
  // texty listu mimo tabulky (kóty, poznámky, popisky pohledů, odkazy děr …) bez čísel pozic
  const texts = res.texts.filter((t) => t.s.trim() && !isBalloonText(t)).map((t) => ({ t, box: textBox(t) as Box })).filter((x) => !inTable(x.box));

  // ---- balónky
  const R = (b: (typeof balloons)[number]) => b.r ?? 4;
  const bbox = (b: (typeof balloons)[number]): Box => [b.x - R(b), b.y - R(b), b.x + R(b), b.y + R(b)];
  for (let i = 0; i < balloons.length; i++) {
    const b = balloons[i];
    const bx = shrink(bbox(b), 0.3);
    for (let j = i + 1; j < balloons.length; j++) {
      const c = balloons[j];
      if (Math.hypot(b.x - c.x, b.y - c.y) < R(b) + R(c) - 0.3) push("balloon-balloon", union(bbox(b), bbox(c)), `${b.pos} × ${c.pos}`);
    }
    for (const x of texts) if (hit(bx, shrink(x.box, 0.2))) push("balloon-text", union(bbox(b), x.box), `${b.pos} × „${x.t.s}“`);
    for (const t of tables) if (hit(bx, t.box)) push("balloon-table", bbox(b), `${b.pos} × ${t.kind}`);
    if (frame && !inside(bbox(b), frame)) push("balloon-frame", bbox(b), String(b.pos));
    if (geo.near(bx).some(([p, q]) => segmentHitsCircle(p, q, [b.x, b.y], R(b) - 0.2))) push("balloon-geometry", bbox(b), String(b.pos));
    // odkazová čára přes cizí balónek
    const from: Vec2 = [b.x, b.y];
    for (const c of balloons) if (c !== b && segmentHitsCircle(from, b.a!, [c.x, c.y], R(c) - 0.3) && Math.hypot(c.x - b.x, c.y - b.y) > 0.5) push("leader-balloon", bbox(c), `${b.pos} → ${c.pos}`);
  }
  const crossings = countCrossings(balloons.map((b) => ({ x: b.x, y: b.y, a: b.a! })));

  // ---- odkazové čáry × kotvy jiných pozic a × kóty (čáry kót a texty mimo tabulky) – kolo 6
  const leader = (b: (typeof balloons)[number]): [Vec2, Vec2] => {
    const dx = b.a![0] - b.x;
    const dy = b.a![1] - b.y;
    const l = Math.hypot(dx, dy) || 1;
    return [[b.x + (dx / l) * R(b), b.y + (dy / l) * R(b)], b.a!];
  };
  for (let i = 0; i < balloons.length; i++) {
    const b = balloons[i];
    const [p, q] = leader(b);
    for (let j = 0; j < balloons.length; j++) {
      const c = balloons[j];
      if (i === j) continue;
      const d = segPointDist(p, q, c.a!);
      if (d.dist >= LEADER_ANCHOR_GAP) continue;
      // kotva na samém konci odkazu (dvě kotvy u sebe) se počítá jednou za dvojici
      if (d.t > 0.98 && j < i) continue;
      push("leader-anchor", [c.a![0] - 1, c.a![1] - 1, c.a![0] + 1, c.a![1] + 1], `${b.pos} → ${c.pos}`);
    }
  }
  // čáry kót: vrstva kót bez balónků (kroužek, odkaz, tečka kotvy) a bez výplní (šipky)
  const own = (pts: Vec2[]) =>
    balloons.some((b) => (pts.length > 8 && pts.every((x) => Math.abs(Math.hypot(x[0] - b.x, x[1] - b.y) - R(b)) < 0.05)) || (pts.length === 2 && pts.some((x) => Math.hypot(x[0] - b.a![0], x[1] - b.a![1]) < 1e-6)));
  const dimSegs: [Vec2, Vec2][] = [];
  for (const pl of res.polys) {
    if (pl.layer !== "dim" || pl.fill || pl.img || own(pl.pts)) continue;
    for (let i = 0; i + 1 < pl.pts.length; i++) dimSegs.push([pl.pts[i], pl.pts[i + 1]]);
  }
  for (const b of balloons) {
    const [p, q] = leader(b);
    const seg = dimSegs.find(([c, d]) => segmentsCross(p, q, c, d));
    if (seg) {
      push("leader-dim", [Math.min(seg[0][0], seg[1][0]), Math.min(seg[0][1], seg[1][1]), Math.max(seg[0][0], seg[1][0]), Math.max(seg[0][1], seg[1][1])], `${b.pos} × ${tr("kóta")}`);
      continue;
    }
    const t = texts.find((x) => segInBox(p, q, shrink(x.box, 0.2)));
    if (t) push("leader-dim", t.box, `${b.pos} × „${t.t.s}“`);
  }

  // ---- texty
  const pairs = textPairs(texts.map((x) => x.box));
  for (let i = 0; i < texts.length; i++) {
    const a = shrink(texts[i].box, 0.25);
    for (const j of pairs(i)) {
      const b = shrink(texts[j].box, 0.25);
      // úchylky „+0,015 / 0“ těsně za vlastním popiskem (šířka popisku je tu odhad, ne skutečné písmo)
      if (texts[i].t.u && texts[i].t.u === texts[j].t.u && [texts[i].t, texts[j].t].some((q) => q.size === 2.2)) continue;
      if (hit(a, b)) push("text-text", union(texts[i].box, texts[j].box), `„${texts[i].t.s}“ × „${texts[j].t.s}“`);
    }
    const g = shrink(texts[i].box, 0.35);
    const gap = symbolGap(texts[i].t, res.texts);
    if (geo.near(g).some(([p, q]) => segInBox(p, q, g)) || (gap && geo.near(gap).some(([p, q]) => segInBox(p, q, gap)))) push("text-geometry", texts[i].box, `„${texts[i].t.s}“`);
    else if (axes.near(g).concat(axes.long).some(([p, q]) => segInBox(p, q, g)) || (!(texts[i].t.bold && /^[A-Z]$/.test(texts[i].t.s)) && axisHit(cuts, g))) push("text-axis", texts[i].box, `„${texts[i].t.s}“`);
    if (frame) {
      const tb = texts[i].box;
      const out = !inside(shrink(tb, 0.3), frame);
      const wholly = tb[2] <= frame[0] || tb[0] >= frame[2] || tb[3] <= frame[1] || tb[1] >= frame[3];
      // celý text v okraji listu (zóny) je záměr; přes čáru rámu ne
      if (out && !(wholly && res.zones)) push("text-frame", tb, `„${texts[i].t.s}“`);
    }
  }
  // ---- text kóty × čára / šipka jiné kóty (kolo 6, R4O1-12 – drawing-overlaps-dim.ts)
  for (const h of dimTextCrossings(res)) {
    if (inTable(h.at)) continue;
    const id = h.by.slice(h.by.indexOf(":") + 1);
    push("text-dim", h.at, `„${h.text.s}“ × ${h.arrow ? tr("šipka kóty {0}", id) : tr("čára kóty {0}", id)}`);
  }
  // ---- dvě kóty na jedné čáře (MO28-80)
  for (const h of sharedLines(res.polys)) push("dim-dim", h.at, h.ids.join(" × "));
  // ---- poznámka nad razítkem („Rozměry v mm“, „List 1/1“) × čára / šipka kóty nebo popisu (MO28-52)
  const title = res.tables?.find((t) => t.kind === "title");
  if (title)
    for (const { t, box } of texts) {
      if (t.u || t.size > 3 || t.rotate || t.y <= title.y - 12 || t.y >= title.y || box[2] < title.x || box[0] > title.x + title.w) continue;
      // odhad šířky je širší než písmo – 15 % na volném konci se nepočítá
      // těsně nad ani pod řádkem čára být nesmí (MT28-13: kóta 277 mezi řádky poznámky)
      const g: Box = [box[0], box[1] - LINE_GAP, box[2] - 0.15 * (box[2] - box[0]), t.y + LINE_GAP];
      const p = res.polys.find((q) => q.u && /^(dim|callout):/.test(q.u) && !q.img && q.pts.some((v, k) => k > 0 && segInBox(q.pts[k - 1], v, g)));
      if (p) push("text-dim", box, `„${t.s}“ × ${tr("čára kóty {0}", unitId(p.u!))}`);
    }
  // ---- text popisu s odkazem × čára / šipka jiné kóty nebo popisu, odkaz na skrytou hranu, kterou jiný pohled ukazuje
  for (const h of calloutTextHits(res)) if (!inTable(h.at)) push("text-dim", h.at, `„${h.text.s}“ × ${h.arrow ? tr("šipka kóty {0}", unitId(h.by)) : tr("čára kóty {0}", unitId(h.by))}`);
  for (const h of calloutsOnHatch(res)) if (!inTable(h.at) && !hits.some((x) => x.kind === "text-geometry" && x.what === `„${h.text.s}“`)) push("text-geometry", h.at, `„${h.text.s}“`);
  for (const h of hiddenLeaders(res)) push("leader-hidden", h.at, `„${h.text}“`);
  // ---- úchylka / text kóty × vlastní vynášecí čára, značky (drsnost, GD&T, základna, svar) × kóty – kolo 18 NS18-03
  for (const h of allElementOverlaps(res)) if (!inTable(h.at)) push(h.kind, h.at, h.what);
  // ---- kóta na razítku nebo jiné tabulce, text nalepený na cizí čáru (MT28-13)
  for (const h of dimsOnTables(res)) push("dim-table", h.at, `${unitId(h.u)} × ${tableName(h.table)}`);
  for (const h of textsOnLines(res)) {
    const what = `„${h.text.s}“ ×`;
    if (!inTable(h.at) && !hits.some((x) => x.kind === "text-dim" && x.what.startsWith(what))) push("text-dim", h.at, `${what} ${tr("čára kóty {0}", unitId(h.by))}`);
  }
  // ---- tabulky × geometrie pohledů
  for (const t of tables) {
    const g = shrink(t.box, 0.5);
    if (geo.near(g).some(([p, q]) => segInBox(p, q, g))) push("table-geometry", t.box, t.kind);
  }
  // ---- čáry rámu, které vedou z okraje listu dovnitř rámu (centrovací značky ISO 5457) × tabulky, texty a balónky (bod 17:
  // značka uprostřed spodního rámu přes záhlaví kusovníku ve sloupcích – dřív „Překryvy na listu: 0“)
  if (frame) {
    for (const [p, q] of frameMarks(res.polys, frame)) {
      for (const t of tables) if (segInBox(p, q, shrink(t.box, 0.3))) push("table-frame", t.box, tr("{0} × značka rámu", t.kind));
      for (const x of texts) if (segInBox(p, q, shrink(x.box, 0.35))) push("text-frame", x.box, `„${x.t.s}“`);
      for (const b of balloons) if (segmentHitsCircle(p, q, [b.x, b.y], R(b) - 0.2)) push("balloon-frame", bbox(b), String(b.pos));
    }
  }
  // ---- pohledy přes sebe, kóta přes cizí pohled, značky přes cokoli (vlna 27, w27vykres/spread.ts)
  if (res.views || res.marks) hits.push(...spreadHits(res, hits));
  const byKind: Partial<Record<OverlapKind, number>> = {};
  for (const h of hits) byKind[h.kind] = (byKind[h.kind] ?? 0) + 1;
  return { total: hits.length, byKind, hits, crossings, balloons: balloons.length };
}

/** název druhu překryvu pro protokol */
export function overlapKindText(k: OverlapKind): string {
  switch (k) {
    case "balloon-balloon": return tr("balónek × balónek");
    case "balloon-text": return tr("balónek × text");
    case "balloon-table": return tr("balónek × tabulka");
    case "balloon-frame": return tr("balónek × rám");
    case "balloon-geometry": return tr("balónek × geometrie");
    case "leader-balloon": return tr("odkazová čára × balónek");
    case "leader-anchor": return tr("odkazová čára × kotva jiné pozice");
    case "leader-dim": return tr("odkazová čára × kóta");
    case "text-text": return tr("text × text");
    case "text-geometry": return tr("text × geometrie");
    case "text-axis": return tr("text × osa");
    case "table-geometry": return tr("tabulka × pohled");
    case "text-frame": return tr("text × rám");
    case "table-frame": return tr("tabulka × rám");
    case "text-dim": return tr("text kóty × čára jiné kóty");
    case "text-ext": return tr("text kóty × vlastní vynášecí čára");
    case "dim-dim": return tr("dvě kóty na jedné čáře");
    case "leader-hidden": return tr("odkaz na skrytou hranu, viditelnou v jiném pohledu");
    case "mark-dim": return tr("značka × kóta");
    case "view-view": return tr("pohled × pohled");
    case "dim-view": return tr("kóta × jiný pohled");
    case "mark-view": return tr("značka × pohled");
    case "mark-mark": return tr("značka × značka nebo text");
    case "dim-table": return tr("kóta × razítko nebo tabulka");
  }
}

/** název tabulky listu do hlášení (VYK-V13): kód druhu → „tabulka revizí“, „kusovník“ … */
const tableName = (kind: string): string =>
  kind === "bom" ? tr("kusovník") : kind === "revisions" ? tr("tabulka revizí") : kind === "holes" ? tr("tabulka děr") : kind === "springs" ? tr("tabulka údajů pružiny") : kind === "title" ? tr("razítko") : kind === "r23" ? tr("tabulka kót k potvrzení (r23)") : kind;

/** rada k překryvu jiné tabulky než kusovníku (VYK-V13): `view` = přes pohled, jinak přes značku rámu */
function tableTip(kind: string, view: boolean): string {
  const name = tableName(kind);
  // kolo 17a (w25k17z/overlap-layout-fix.ts): formát / měřítko listu radí jen ověřená zkouška v textu hlášení – obecná rada pryč
  if (!view) return tr("{0} přes čáru nebo centrovací značku rámu", name);
  if (kind === "revisions") return tr("tabulka revizí (vpravo nahoře) přes pohled: starší revize lze z tabulky smazat (výkres revize smazat A)");
  return tr("{0} přes pohled", name);
}

/** rada podle druhů překryvů */
export function overlapAdvice(o: SheetOverlaps): string {
  const k = o.byKind;
  const tips: string[] = [];
  if (k["balloon-balloon"] || k["balloon-text"] || k["balloon-geometry"] || k["leader-balloon"] || k["leader-anchor"] || k["leader-dim"] || k["balloon-table"] || k["balloon-frame"])
    tips.push(tr("rozdělte pozice do pohledů (výkres pozice pohled horní 13-30), posuňte a zamkněte pozici (výkres vygenerované posun pos:7 dx dy · výkres pozice zamknout 7)"));
  // VYK-V13 (kolo 4): rada podle tabulky, která skutečně koliduje – u tabulky revizí, děr, pružiny či razítka ne „rozdělte kusovník“
  const hitTables = (kind: OverlapKind) => new Set(o.hits.filter((h) => h.kind === kind).map((h) => h.what.split(" ")[0]));
  const tf = hitTables("table-frame");
  const tg = hitTables("table-geometry");
  if (k["table-frame"] && (tf.has("bom") || !tf.size)) tips.push(tr("tabulka přes čáru nebo centrovací značku rámu: kusovník nad razítkem / na samostatném listu (výkres kusovník nad | list)"));
  if (k["table-geometry"] && (tg.has("bom") || !tg.size)) tips.push(tr("kusovník ve sloupcích nebo na samostatném listu (výkres kusovník sloupce | list)"));
  for (const t of new Set([...tf, ...tg])) if (t !== "bom") tips.push(tableTip(t, tg.has(t)));
  if (k["text-text"] || k["text-geometry"] || k["text-axis"] || k["text-frame"] || k["text-dim"] || k["text-ext"] || k["dim-dim"] || k["mark-dim"]) tips.push(textOverlapTip()); // vlna 25 kolo 12 (mcpx): jen úpravy, které výkres upravit u daného druhu přijme
  if (k["dim-table"]) tips.push(tr("kóta na razítku nebo tabulce: výkres uspořádat nebo výkres auto"));
  if (k["leader-hidden"]) tips.push(tr("popis do pohledu, kde je hrana vidět: výkres dokótovat"));
  if (k["view-view"] || k["dim-view"]) tips.push(tr("pohledy přes sebe: výkres uspořádat, menší měřítko nebo větší formát (výkres auto)"));
  if (k["mark-view"] || k["mark-mark"]) tips.push(tr("značky na volné místo: výkres uspořádat"));
  return tips.join("; ");
}

/** „3 (balónek × text 2, text × text 1)“ – počet a druhy */
export function overlapSummary(o: SheetOverlaps): string {
  if (!o.total) return "0";
  return `${o.total} (${OVERLAP_KINDS.filter((k) => o.byKind[k]).map((k) => `${overlapKindText(k)} ${o.byKind[k]}`).join(", ")})`;
}

/**
 * Překryvy bez textů, které už protokol ohlásil po poznámce (překryv / přesah rámečku poznámky z příkazu výkresu, s id a radou
 * „výkres upravit aN posun=…“) – táž věc se v hlášení celého listu neopakuje jinými slovy. Počet listu (`overlaps=`) zůstává úplný.
 */
export function withoutKnownTexts(o: SheetOverlaps, texts: Iterable<string>): SheetOverlaps {
  const q = new Set([...texts].filter((t) => t.trim()).map((t) => `„${t}“`));
  if (!q.size) return o;
  const known = (h: OverlapHit) => (h.kind === "text-frame" || h.kind === "text-geometry" ? q.has(h.what) : h.kind === "text-text" ? [...q].some((t) => h.what.startsWith(`${t} × `) || h.what.endsWith(` × ${t}`)) : false);
  const hits = o.hits.filter((h) => !known(h));
  if (hits.length === o.hits.length) return o;
  const byKind: Partial<Record<OverlapKind, number>> = {};
  for (const h of hits) byKind[h.kind] = (byKind[h.kind] ?? 0) + 1;
  return { ...o, total: hits.length, byKind, hits };
}

/** text hlášení ⚠ drawing.overlap pro list (null = bez překryvů) */
export function overlapIssueText(o: SheetOverlaps): string | null {
  if (!o.total) return null;
  const ex = o.hits.slice(0, 3).map((h) => (h.kind === "table-geometry" ? tableName(h.what) : h.what)).join("; ");
  return tr("{0} překryvů – {1}; např. {2} – {3}", o.total, OVERLAP_KINDS.filter((k) => o.byKind[k]).map((k) => `${overlapKindText(k)} ${o.byKind[k]}`).join(", "), ex, overlapAdvice(o));
}

type Layer = { geo: SegIndex; axes: ReturnType<typeof axisSegs>; dims: DimLines };
/** čáry listu rozdělené pro sondu; tentýž list bez kót se zkouší stokrát (každá přesouvaná kóta), zařadí se proto jednou (MO28-105) */
const layers = new WeakMap<DrawingResult["polys"], Layer>();
function probeLayer(polys: DrawingResult["polys"]): Layer {
  const geo = new SegIndex();
  for (const p of polys) {
    if (p.fill || p.img || (p.layer !== "visible" && p.layer !== "thin" && !p.rev)) continue;
    geo.addPoly(p);
  }
  return { geo, axes: [...axisSegs(polys), ...cutSegs(polys)], dims: dimLines(polys) };
}

/**
 * Sonda překryvů pro rozmístění kót (vlna 24, kolo 4 – OPP1-23: `výkres dokótovat`, `výkres tolerance`, GUI „Doplnit vše“):
 * kontext listu (geometrie pohledů, texty mimo tabulky, tabulky, balónky, rám) se postaví jednou a `textHits(texts)` vrátí,
 * kolik překryvů by přidaly nové texty – stejná kritéria jako `sheetOverlaps` (text × text, text × geometrie, text × osa, text přes rám),
 * přísněji jen tam, kde `sheetOverlaps` text v tabulce nevidí (text kóty v tabulce / razítku je také překryv).
 * `lineHits(segs)` = úsečky kóty přes texty kontextu (kótovací / odkazová čára přes cizí číslo).
 */
export class OverlapProbe {
  /** list a k němu čáry ostatních poznámek */
  private readonly layers: Layer[];
  private readonly boxes: Box[];
  private readonly tables: Box[];
  private readonly zones: ReturnType<typeof tableZones>;
  private readonly balloons: Box[];
  private readonly frame: Box | null;
  private readonly marks: [Vec2, Vec2][];
  /** `more` = čáry poznámek navíc k `res.polys` (ty se mezi sondami nemění) */
  constructor(res: Pick<DrawingResult, "polys" | "texts" | "balloons" | "tables" | "frameRect">, more: DrawingResult["polys"] = []) {
    let base = layers.get(res.polys);
    if (!base) layers.set(res.polys, (base = probeLayer(res.polys)));
    this.layers = more.length ? [base, probeLayer(more)] : [base];
    this.tables = (res.tables ?? []).map(rbox);
    this.zones = tableZones(res.tables);
    this.balloons = (res.balloons ?? []).filter((b) => b.a && b.r).map((b) => [b.x - (b.r ?? 4), b.y - (b.r ?? 4), b.x + (b.r ?? 4), b.y + (b.r ?? 4)] as Box);
    this.frame = res.frameRect ? rbox(res.frameRect) : null;
    this.marks = this.frame ? [...frameMarks(res.polys, this.frame), ...frameMarks(more, this.frame)] : [];
    this.boxes = res.texts.filter((t) => t.s.trim()).map((t) => textBox(t) as Box).filter((b) => !this.tables.some((t) => inside(shrink(b, 0.3), t)));
  }
  /** překryvy, které přidají texty `texts` (každý text nejvýš jednou) */
  textHits(texts: readonly DText[]): number {
    let n = 0;
    for (const t of texts) {
      if (!t.s.trim()) continue;
      const box = textBox(t) as Box;
      const a = shrink(box, 0.25);
      const g = shrink(box, 0.35);
      const gap = symbolGap(t, texts);
      if (this.boxes.some((b) => hit(a, shrink(b, 0.25)))) n++;
      else if (this.layers.some((l) => l.geo.near(g).some(([p, q]) => segInBox(p, q, g)) || (gap && l.geo.near(gap).some(([p, q]) => segInBox(p, q, gap))))) n++;
      else if (this.layers.some((l) => axisHit(l.axes, g))) n++; // středová čára přes text (vd1 – R4O1-13)
      else if (this.tables.some((b) => hit(g, b)) || this.balloons.some((b) => hit(g, b))) n++;
      else if (this.frame && !inside(shrink(box, 0.3), this.frame)) n++;
      else if (this.marks.some(([p, q]) => segInBox(p, q, g))) n++; // centrovací značka rámu přes text (vd1 – REG4-2-5, x-opp1-20)
      else if (this.layers.some((l) => dimTextCrossings({ polys: [], texts: [t] }, l.dims).length)) n++; // text × čára jiné kóty (vd2 – R4O1-12)
    }
    return n;
  }
  /** úsečky (kótovací, pomocné, odkazové čáry) přes texty kontextu */
  lineHits(segs: readonly [Vec2, Vec2][]): number {
    // čára kóty na razítku nebo tabulce (MT28-13)
    let n = segs.some(([p, q]) => segInZone(p, q, this.zones)) ? 1 : 0;
    for (const b of this.boxes) {
      const s = shrink(b, 0.2);
      for (const g of segs)
        if (segInBox(g[0], g[1], s)) {
          n++;
          break;
        }
    }
    return n;
  }
}
