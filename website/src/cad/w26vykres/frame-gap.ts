/**
 * Vlna 26 (V26-01): kóta u rámu listu. Kótovací čára nebo text blíž než 4 mm k rámu na listu sice leží, ale na papíře
 * splývá s rámem a středicí značkou – kóta se přesune do volné řady blíž k pohledu nebo na jeho druhou stranu.
 */
import { calloutsOnHatch, calloutTextHits, unitId } from "../w27vykres/callout-hits";
import { textBox, withAnnotations, type DrawingResult } from "../drawing";
import { segInBox, sheetOverlaps, type OverlapHit, type SheetOverlaps } from "../drawing-overlaps";
import { tr } from "../i18n";
import { throughHole } from "./leader-hole";
import type { DrawingAnnotation, Vec2 } from "../types";

export const FRAME_GAP = 4;

/** poznámky nad razítkem („Rozměry v mm“, „List 1/1“): obdélníky s okrajem 1 mm, kam kóta ani popis nesmí (B5) */
export function noteBand(res: Pick<DrawingResult, "texts" | "tables">): [number, number, number, number][] {
  const t = (res.tables ?? []).find((x) => x.kind === "title");
  if (!t) return [];
  return res.texts.filter((q) => !q.u && q.size <= 3 && q.y > t.y - 12 && q.y < t.y && q.x >= t.x - 1 && q.x <= t.x + t.w + 1).map((q) => {
    const b = textBox(q);
    return [b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1];
  });
}

/** jednotky kót (kóta, popis), které leží blíž než `FRAME_GAP` k rámu */
export function tightAtFrame(res: Pick<DrawingResult, "polys" | "texts" | "frameRect" | "tables">): string[] {
  const f = res.frameRect;
  if (!f) return [];
  const g = FRAME_GAP - 0.01;
  const out = (p: Vec2) => p[0] < f.x + g || p[0] > f.x + f.w - g || p[1] < f.y + g || p[1] > f.y + f.h - g;
  const ids = new Set<string>();
  const band = noteBand(res);
  for (const p of res.polys) if (p.u && /^(dim|callout):/.test(p.u) && (p.pts.some(out) || band.some((b) => p.pts.some((q, k) => k > 0 && segInBox(p.pts[k - 1], q, b))))) ids.add(p.u);
  for (const t of res.texts) {
    if (!t.u || !/^(dim|callout):/.test(t.u)) continue;
    // odhad šířky (0,6 výšky na znak) je širší než skutečné písmo – bez 15 % na volném konci
    const b = textBox(t);
    const [dx, dy] = b[2] - b[0] > b[3] - b[1] ? [0.15 * (b[2] - b[0]), 0] : [0, 0.15 * (b[3] - b[1])];
    const [l, r] = t.anchor === "start" ? [0, dx] : t.anchor === "end" ? [dx, 0] : [dx / 2, dx / 2];
    if (out([b[0] + l, b[1] + dy]) || out([b[2] - r, b[3] - dy])) ids.add(t.u);
  }
  return [...ids];
}

/**
 * Překryvy listu včetně popisu s odkazem („2× Ø10 skrz“) přeťatého kótovací nebo vynášecí čarou – kontrola listu
 * (`dimTextCrossings`) hlídá jen texty délkových kót.
 */
export function overlapsAll(res: DrawingResult): number {
  return fullOverlaps(res).total;
}

/**
 * MO28-63: tytéž překryvy i s místem a popisem – jediný zdroj počtu pro hodnocení listu, `výkres stav`, řádek D `overlaps=`,
 * otevřené body výstupu i volbu listu. Popis přeťatý kótou a písmeno řezu, kterým vede čára, jsou druh „text × čára kóty“.
 */
export function fullOverlaps(res: DrawingResult): SheetOverlaps {
  const o = sheetOverlaps(res);
  const seen = new Set(calloutTextHits(res).map((h) => unitId(h.text.u!)));
  const more: OverlapHit[] = [];
  const hit = (s: string, u: string, at: OverlapHit["at"]) => more.push({ kind: "text-dim", at, what: `„${s}“ × ${tr("čára kóty {0}", u)}` });
  for (const h of nearCallouts(res)) {
    if (seen.has(h.id)) continue;
    seen.add(h.id);
    hit(h.s, h.by, h.at);
  }
  const done = new Set<string>();
  for (const h of letterHits(res)) {
    if (done.has(h.u)) continue;
    done.add(h.u);
    hit(h.s, h.u, h.at);
  }
  if (!more.length) return o;
  return { ...o, total: o.total + more.length, byKind: { ...o.byKind, "text-dim": (o.byKind["text-dim"] ?? 0) + more.length }, hits: [...o.hits, ...more] };
}

/** id kót, jejichž čára vede písmenem řezu („A“) nebo těsně u něj – písmeno není text kóty, kontrola listu ho nehlídá */
function letterHits(res: DrawingResult): { s: string; u: string; at: [number, number, number, number] }[] {
  const lines = res.polys.filter((p) => p.u?.startsWith("dim:") && !p.img);
  const out: { s: string; u: string; at: [number, number, number, number] }[] = [];
  for (const t of res.texts) {
    if (!t.bold || !/^[A-Z]$/.test(t.s)) continue;
    const b = textBox(t);
    const box: [number, number, number, number] = [b[0] - 0.8, b[1] + 0.2, b[2] + 0.8, b[3] - 0.4];
    for (const p of lines) if (p.pts.some((q, k) => k > 0 && segInBox(p.pts[k - 1], q, box))) out.push({ s: t.s, u: p.u!.slice(4), at: box });
  }
  // tlustý konec stopy řezu a jeho šipka přes číslo kóty („80“ pod svislým řezem)
  const ends = res.polys.filter((p) => p.layer === "cut" && !p.fill && !p.img && !p.u && (p.width ?? 0) >= 0.35);
  for (const t of ends.length ? res.texts : []) {
    if (!t.u?.startsWith("dim:") || !t.s.trim()) continue;
    const b = textBox(t);
    const box: [number, number, number, number] = [b[0], b[1] - 0.6, b[2], b[3] - 0.4];
    if (ends.some((p) => p.pts.some((q, k) => k > 0 && segInBox(p.pts[k - 1], q, box)))) out.push({ s: t.s, u: t.u.slice(4), at: box });
  }
  return out;
}
const crossedCutLetters = (res: DrawingResult): string[] => [...new Set(letterHits(res).map((h) => h.u))];
/** písmena (řezů, detailů), kterými vede čára kóty */
export const crossedLetters = (res: DrawingResult): string[] => [...new Set(letterHits(res).map((h) => h.s).filter((x) => /^[A-Z]$/.test(x)))];

/** kóty u písmene řezu o kousek dál od pohledu; jen když překryvů ubude a kóta neskončí u rámu */
export function clearCutLetters(res: DrawingResult, anns0: DrawingAnnotation[]): DrawingAnnotation[] {
  let anns = anns0;
  for (const id of crossedCutLetters(withAnnotations(res, anns))) {
    const a = anns.find((x) => x.id === id);
    if (!a || a.type !== "dim" || a.placed === "user" || !a.offset) continue;
    const now = withAnnotations(res, anns);
    const [n, tight] = [overlapsAll(now), tightAtFrame(now).length];
    for (const d of [2, 3, 4, 5, 7, 9]) {
      const next = anns.map((x) => (x.id === id ? ({ ...a, offset: a.offset + Math.sign(a.offset) * d } as DrawingAnnotation) : x));
      const r = withAnnotations(res, next);
      if (overlapsAll(r) >= n || tightAtFrame(r).length > tight) continue;
      anns = next;
      break;
    }
  }
  return anns;
}

/** id popisů s odkazem, jejichž text přetíná čára délkové kóty nebo jiného popisu */
export function crossedCallouts(res: DrawingResult): string[] {
  const ids = calloutTextHits(res).flatMap((h) => (h.text.u!.startsWith("callout:") ? [unitId(h.text.u!)] : []));
  return [...new Set([...ids, ...nearCallouts(res).map((h) => h.id)])];
}
function nearCallouts(res: DrawingResult): { id: string; s: string; by: string; at: [number, number, number, number] }[] {
  // i odkazová čára a podtržení jiného popisu („Ø10,1 skrz“ přes „2× Ø8 skrz“)
  const lines = res.polys.filter((p) => p.u && /^(dim|callout):/.test(p.u) && !p.fill && !p.img);
  if (!lines.length) return [];
  const out: { id: string; s: string; by: string; at: [number, number, number, number] }[] = [];
  for (const t of res.texts) {
    if (!t.u?.startsWith("callout:") || !t.s.trim()) continue;
    const b = textBox(t);
    const w = b[2] - b[0];
    // odhad šířky je širší než písmo: 12 % na volném konci se nepočítá
    const [l, r] = t.anchor === "start" ? [0, 0.12 * w] : t.anchor === "end" ? [0.12 * w, 0] : [0.06 * w, 0.06 * w];
    const box: [number, number, number, number] = [b[0] + l - 0.3, b[1] - 0.2, b[2] - r + 0.3, b[3] - 0.4];
    const p = lines.find((l) => l.u !== t.u && l.pts.some((q, k) => k > 0 && segInBox(l.pts[k - 1], q, box)));
    if (p) out.push({ id: t.u.slice(8), s: t.s, by: unitId(p.u!), at: box });
  }
  return out;
}

/** popisy přeťaté kótou na volné místo kolem díry (šipka zůstává); jen když překryvů ubude */
export function moveCallouts(res: DrawingResult, anns0: DrawingAnnotation[]): DrawingAnnotation[] {
  let anns = anns0;
  const full = withAnnotations(res, anns);
  for (const id of new Set([...crossedCallouts(full), ...calloutsOnHatch(full).map((h) => unitId(h.text.u!))])) {
    const a = anns.find((x) => x.id === id);
    const v = a && res.views.find((x) => x.key === a.view);
    if (!a || a.type !== "callout" || a.placed === "user" || !v) continue;
    let n = overlapsAll(withAnnotations(res, anns));
    // šipka míří na kružnici ze strany popisu (jinak by vedla přes díru)
    const arc = (v.ents ?? []).flatMap((e) => (e.t === "arc" && Math.abs(Math.hypot(a.tip[0] - e.c[0], a.tip[1] - e.c[1]) - e.r) < 0.02 ? [e] : [])).sort((p, q) => q.r - p.r)[0];
    const r3 = (x: number) => Math.round(x * 1000) / 1000;
    // MT28-15: z oblouku zaoblení je na dílu jen kus – šipka smí jen na něj, jinak by mířila do prázdna a kóta by se nepočítala
    const TAU = 2 * Math.PI;
    const own = (v.ents ?? []).flatMap((e) => (arc && e.t === "arc" && Math.abs(e.r - arc.r) < 0.02 && Math.hypot(e.c[0] - arc.c[0], e.c[1] - arc.c[1]) < 0.02 ? [e] : []));
    const onArc = (t: number) => own.some((e) => ((((t - Math.min(e.a0, e.a0 + e.da)) % TAU) + TAU) % TAU) <= Math.abs(e.da) + 1e-6);
    // poloha, která při nynějším rozmístění neprošla, ve druhém kole neprojde znovu (MO28-26)
    const failed = new Set<string>();
    // nejdřív jen odkazy, které nevedou přes jinou díru (B6)
    for (const clean of [true, false]) {
    for (const d of [10, 16, 24, 34, 46]) {
      for (const ang of [-45, 45, -135, 135, -60, 60, -120, 120, -20, 20, -160, 160]) {
        const t = (ang * Math.PI) / 180;
        const tip: Vec2 = arc && onArc(t) ? [r3(arc.c[0] + arc.r * Math.cos(t)), r3(arc.c[1] + arc.r * Math.sin(t))] : a.tip;
        const at: Vec2 = [r3(tip[0] + (d * Math.cos(t)) / v.s), r3(tip[1] + (d * Math.sin(t)) / v.s)];
        const next = anns.map((x) => (x.id === id ? ({ ...a, tip, at } as DrawingAnnotation) : x));
        if (clean && throughHole(v, { ...a, tip, at })) continue;
        if (failed.has(`${d}/${ang}`)) continue;
        const r = withAnnotations(res, next);
        const m = overlapsAll(r);
        if (m >= n || tightAtFrame(r).includes(`callout:${id}`)) {
          failed.add(`${d}/${ang}`);
          continue;
        }
        [anns, n] = [next, m];
        failed.clear();
        break;
      }
      if (!crossedCallouts(withAnnotations(res, anns)).includes(id)) break;
    }
    if (!crossedCallouts(withAnnotations(res, anns)).includes(id)) break;
    }
  }
  return anns;
}

/** délkové kóty u rámu do volné řady blíž k pohledu / na druhou stranu; překryvů nesmí přibýt */
export function awayFromFrame(res: DrawingResult, anns0: DrawingAnnotation[]): DrawingAnnotation[] {
  let anns = anns0;
  let now = withAnnotations(res, anns);
  let tight = tightAtFrame(now);
  if (!tight.length) return anns;
  let n = overlapsAll(now);
  for (const a of anns0) {
    if (a.type !== "dim" || (a.kind !== "horizontal" && a.kind !== "vertical") || a.view === "sheet" || a.placed === "user" || !tight.includes(`dim:${a.id}`)) continue;
    const v = res.views.find((x) => x.key === a.view);
    if (!v) continue;
    const k = a.kind === "horizontal" ? 1 : 0;
    const lo = k ? v.py : v.px;
    const hi = lo + (k ? v.h : v.w) * v.s;
    const at = lo + (a.a[k] - (k ? v.y0 : v.x0)) * v.s; // měřený bod na listu
    // řady rovnoběžných kót téhož pohledu drží rozestup (ISO 129-1, 7 mm)
    const rows = anns.flatMap((x) => (x.type === "dim" && x.id !== a.id && x.kind === a.kind && x.view === a.view ? [lo + (x.a[k] - (k ? v.y0 : v.x0)) * v.s + x.offset] : []));
    let best: DrawingAnnotation[] | null = null;
    for (const line of [10, 8, 12, 15, 17, 20, 22, 25].flatMap((d) => [hi + d, lo - d])) {
      if (rows.some((y) => Math.abs(y - line) < 6.5)) continue;
      const next = anns.map((x) => (x.id === a.id ? ({ ...a, offset: Math.round((line - at) * 100) / 100 } as DrawingAnnotation) : x));
      const r = withAnnotations(res, next);
      const m = overlapsAll(r);
      const q = tightAtFrame(r);
      if (q.length >= tight.length) continue;
      if (m > n) {
        best ??= next;
        continue;
      }
      [anns, now, n, tight, best] = [next, r, m, q, null];
      break;
    }
    // místo u pohledu drží jen popis díry → posune se popis
    if (best) {
      const next = moveCallouts(res, best);
      const r = withAnnotations(res, next);
      const m = overlapsAll(r);
      if (m <= n) [anns, now, n, tight] = [next, r, m, tightAtFrame(r)];
    }
  }
  return anns;
}

/**
 * Posun celé skupiny pohledů i s kótami, po kterém nic není u rámu ani v razítku (null = na listu na něj není místo).
 * Vychází ze skutečných kót hotového listu – rozmístění pohledů zná jen odhad místa pro ně.
 */
export function shiftFromFrame(res: DrawingResult): [number, number] | null {
  const f = res.frameRect;
  if (!f) return null;
  type B = [number, number, number, number];
  const boxes: B[] = res.views.filter((v) => v.key !== "iso").map((v) => [v.px, v.py, v.px + v.w * v.s, v.py + v.h * v.s]);
  for (const p of res.polys)
    if (p.pts.length && ((p.u && /^(dim|callout):/.test(p.u)) || p.layer === "cut")) boxes.push([Math.min(...p.pts.map((q) => q[0])), Math.min(...p.pts.map((q) => q[1])), Math.max(...p.pts.map((q) => q[0])), Math.max(...p.pts.map((q) => q[1]))]);
  for (const t of res.texts) if ((t.u && /^(dim|callout):/.test(t.u)) || (t.bold && /^[A-Z](–[A-Z])?$/.test(t.s))) boxes.push(textBox(t));
  if (!boxes.length) return null;
  const ext = [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))];
  // poznámky nad razítkem („Rozměry v mm“) zabírají pás 9 mm; kótě nad nimi stačí 1 mm (gaps přičítá rozdíl)
  const walls: B[] = (res.tables ?? []).map((t) => [t.x, t.y - 9, t.x + t.w, t.y + t.h]);
  // vodorovná a svislá mezera zvlášť: svisle bývá list plný (nadpis řezu nahoře, razítko dole) – tam stačí nezhoršit
  const gaps = (dx: number, dy: number): [number, number] => {
    let gx = Math.min(ext[0] + dx - f.x, f.x + f.w - ext[2] - dx);
    let gy = Math.min(ext[1] + dy - f.y, f.y + f.h - ext[3] - dy);
    for (const b of boxes)
      for (const w of walls) {
        const x = Math.max(b[0] + dx - w[2], w[0] - b[2] - dx);
        const y = Math.max(b[1] + dy - w[3], w[1] - b[3] - dy) + FRAME_GAP;
        if (y >= x) gy = Math.min(gy, y);
        else gx = Math.min(gx, x);
      }
    return [gx, gy];
  };
  const g0 = gaps(0, 0);
  const need = [Math.min(FRAME_GAP + 1, Math.max(g0[0], 0) + 1), Math.min(FRAME_GAP + 1, Math.max(g0[1], 0))];
  let best: { d: [number, number]; sc: number } | null = null;
  for (let dx = -60; dx <= 60; dx += 2)
    for (let dy = -60; dy <= 60; dy += 2) {
      const [gx, gy] = gaps(dx, dy);
      if ((!dx && !dy) || gx < need[0] - 1e-6 || gy < need[1] - 1e-6) continue;
      // středicí značka listu sahá 5 mm do rámu – lépe 8 mm a víc; pak nejmenší posun
      const sc = 2 * Math.min(gx, 10) + 2 * Math.min(gy, 10) - 0.05 * Math.hypot(dx, dy);
      if (!best || sc > best.sc) best = { d: [dx, dy], sc };
    }
  return best?.d ?? null;
}
